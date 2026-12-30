import { Student } from '../models/Student.js';
import { SurveySubmission } from '../models/SurveySubmission.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { UploadedFile } from '../models/UploadedFile.js';
import { VoiceRecording } from '../models/VoiceRecording.js';
import { toCsv } from '../services/exportService.js';
import { removeStoredFile } from '../services/storageService.js';

export async function listStudents(req, res, next) {
  try {
    const search = String(req.query.search || '').trim();
    const statusFilter = String(req.query.status || 'all');
    const careerFilter = String(req.query.career || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit) || 20));

    const studentFilter = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      studentFilter.$or = [
        { fullName: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }

    const students = await Student.find(studentFilter).sort({ updatedAt: -1 }).lean();
    const studentIds = students.map((s) => s._id);

    const [submissions, screenshots, voiceNotes, careerResponses] = await Promise.all([
      SurveySubmission.find({ studentId: { $in: studentIds } })
        .sort({ updatedAt: -1 })
        .lean(),
      UploadedFile.find({
        studentId: { $in: studentIds },
        category: 'screenshot',
        status: 'active',
      })
        .select('studentId submissionId')
        .lean(),
      VoiceRecording.find({
        studentId: { $in: studentIds },
        status: 'active',
      })
        .select('studentId submissionId durationSeconds')
        .lean(),
      StudentResponse.find({
        studentId: { $in: studentIds },
        $or: [{ analyticsTagSnapshot: 'career_plans' }, { questionKey: 'q_career_plans' }],
      })
        .select('studentId submissionId answerValue answerLabelsSnapshot')
        .lean(),
    ]);

    const latestSubmissionByStudent = new Map();
    for (const sub of submissions) {
      const key = String(sub.studentId);
      if (!latestSubmissionByStudent.has(key)) {
        latestSubmissionByStudent.set(key, sub);
      }
    }

    const screenshotStudents = new Set(screenshots.map((f) => String(f.studentId)));
    const voiceByStudent = new Map();
    for (const v of voiceNotes) {
      voiceByStudent.set(String(v.studentId), v);
    }
    const careerByStudent = new Map();
    for (const cr of careerResponses) {
      careerByStudent.set(String(cr.studentId), {
        values: Array.isArray(cr.answerValue) ? cr.answerValue : [],
        labels: cr.answerLabelsSnapshot || [],
      });
    }

    let enriched = students.map((s) => {
      const idStr = String(s._id);
      const sub = latestSubmissionByStudent.get(idStr) || null;
      const career = careerByStudent.get(idStr) || { values: [], labels: [] };
      const voice = voiceByStudent.get(idStr) || null;

      return {
        _id: s._id,
        fullName: s.fullName,
        email: s.email,
        dateOfBirth: s.dateOfBirth,
        createdAt: s.createdAt,
        latestSubmission: sub
          ? {
              _id: sub._id,
              status: sub.status,
              completionPercentage: sub.completionPercentage,
              answeredCount: sub.answeredCount,
              totalApplicableQuestions: sub.totalApplicableQuestions,
              surveyVersionNumber: sub.surveyVersionNumber,
              telegramJoinClicked: sub.telegramJoinClicked,
              telegramMembershipVerified: sub.telegramMembershipVerified,
              startedAt: sub.startedAt,
              completedAt: sub.completedAt,
              updatedAt: sub.updatedAt,
            }
          : null,
        careerPlans: career.labels,
        careerValues: career.values,
        hasScreenshot: screenshotStudents.has(idStr),
        hasVoiceRecording: Boolean(voice),
        voiceDurationSeconds: voice?.durationSeconds || 0,
      };
    });

    if (statusFilter === 'completed') {
      enriched = enriched.filter((item) => item.latestSubmission?.status === 'completed');
    } else if (statusFilter === 'in_progress') {
      enriched = enriched.filter(
        (item) => !item.latestSubmission || item.latestSubmission.status === 'in_progress'
      );
    }

    if (careerFilter) {
      enriched = enriched.filter(
        (item) =>
          item.careerValues.includes(careerFilter) ||
          item.careerPlans.some((lbl) => lbl.toLowerCase().includes(careerFilter.toLowerCase()))
      );
    }

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const items = enriched.slice(offset, offset + limit);

    res.json({
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getStudentProfile(req, res, next) {
  try {
    const { studentId } = req.params;
    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ error: 'Student record not found.' });
    }

    const [submissions, responses, files, voiceRecordings] = await Promise.all([
      SurveySubmission.find({ studentId }).sort({ createdAt: -1 }).lean(),
      StudentResponse.find({ studentId }).sort({ answeredAt: 1 }).lean(),
      UploadedFile.find({ studentId, status: 'active' }).sort({ createdAt: -1 }).lean(),
      VoiceRecording.find({ studentId, status: 'active' }).sort({ createdAt: -1 }).lean(),
    ]);

    const groupedBySubmission = submissions.map((sub) => {
      const subResponses = responses.filter((r) => String(r.submissionId) === String(sub._id));
      const sectionOrder = [];
      const sectionsMap = new Map();

      for (const r of subResponses) {
        if (!sectionsMap.has(r.sectionKey)) {
          const entry = {
            sectionKey: r.sectionKey,
            sectionTitle: r.sectionTitleSnapshot,
            responses: [],
          };
          sectionsMap.set(r.sectionKey, entry);
          sectionOrder.push(entry);
        }
        sectionsMap.get(r.sectionKey).responses.push(r);
      }

      return {
        ...sub,
        sections: sectionOrder,
        files: files.filter((f) => String(f.submissionId) === String(sub._id)),
        voiceRecordings: voiceRecordings.filter((v) => String(v.submissionId) === String(sub._id)),
      };
    });

    res.json({
      student,
      submissions: groupedBySubmission,
      files,
      voiceRecordings,
    });
  } catch (err) {
    next(err);
  }
}

export async function exportStudentsData(req, res, next) {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const [students, submissions, responses] = await Promise.all([
      Student.find().sort({ createdAt: -1 }).lean(),
      SurveySubmission.find().sort({ updatedAt: -1 }).lean(),
      StudentResponse.find().lean(),
    ]);

    const latestSubByStudent = new Map();
    for (const sub of submissions) {
      const sid = String(sub.studentId);
      if (!latestSubByStudent.has(sid)) latestSubByStudent.set(sid, sub);
    }

    const responsesBySub = new Map();
    for (const r of responses) {
      const key = String(r.submissionId);
      if (!responsesBySub.has(key)) responsesBySub.set(key, []);
      responsesBySub.get(key).push(r);
    }

    if (format === 'json') {
      const payload = students.map((s) => {
        const sub = latestSubByStudent.get(String(s._id)) || null;
        return {
          student: s,
          submission: sub,
          responses: sub ? responsesBySub.get(String(sub._id)) || [] : [],
        };
      });
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="students-assessment-export.json"');
      return res.send(JSON.stringify(payload, null, 2));
    }

    // Collect distinct question titles/keys in order for dynamic CSV columns
    const questionColumnsMap = new Map();
    for (const r of responses) {
      if (!questionColumnsMap.has(r.questionKey)) {
        questionColumnsMap.set(r.questionKey, r.questionTitleSnapshot);
      }
    }

    const headers = [
      { key: 'fullName', label: 'Full Name' },
      { key: 'email', label: 'Email Address' },
      { key: 'dateOfBirth', label: 'Date of Birth' },
      { key: 'status', label: 'Assessment Status' },
      { key: 'completionPercentage', label: 'Completion %' },
      { key: 'telegramJoinClicked', label: 'Telegram Join Clicked' },
      { key: 'telegramMembershipVerified', label: 'Telegram Verified' },
      { key: 'completedAt', label: 'Completed At' },
      ...Array.from(questionColumnsMap.entries()).map(([qKey, title]) => ({
        key: `q_${qKey}`,
        label: title,
      })),
    ];

    const rows = students.map((s) => {
      const sub = latestSubByStudent.get(String(s._id));
      const subResponses = sub ? responsesBySub.get(String(sub._id)) || [] : [];
      const row = {
        fullName: s.fullName,
        email: s.email,
        dateOfBirth: s.dateOfBirth ? new Date(s.dateOfBirth).toISOString().slice(0, 10) : '',
        status: sub?.status || 'not_started',
        completionPercentage: sub?.completionPercentage ?? 0,
        telegramJoinClicked: sub?.telegramJoinClicked ? 'Yes' : 'No',
        telegramMembershipVerified: sub?.telegramMembershipVerified ? 'Yes' : 'No',
        completedAt: sub?.completedAt ? new Date(sub.completedAt).toISOString() : '',
      };

      for (const r of subResponses) {
        row[`q_${r.questionKey}`] =
          r.answerLabelsSnapshot?.length > 0 ? r.answerLabelsSnapshot.join('; ') : r.answerValue;
      }
      return row;
    });

    const csv = toCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="students-assessment-export.csv"');
    return res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function exportSingleStudent(req, res, next) {
  try {
    const { studentId } = req.params;
    const format = String(req.query.format || 'csv').toLowerCase();

    const student = await Student.findById(studentId).lean();
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const submissions = await SurveySubmission.find({ studentId }).sort({ createdAt: -1 }).lean();
    const responses = await StudentResponse.find({ studentId }).sort({ answeredAt: 1 }).lean();

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="student-${student._id}-report.json"`
      );
      return res.send(JSON.stringify({ student, submissions, responses }, null, 2));
    }

    const headers = [
      { key: 'section', label: 'Section' },
      { key: 'question', label: 'Question' },
      { key: 'answer', label: 'Response' },
      { key: 'answeredAt', label: 'Answered At' },
    ];

    const rows = responses.map((r) => ({
      section: r.sectionTitleSnapshot,
      question: r.questionTitleSnapshot,
      answer: r.answerLabelsSnapshot?.length > 0 ? r.answerLabelsSnapshot.join('; ') : r.answerValue,
      answeredAt: r.answeredAt ? new Date(r.answeredAt).toISOString() : '',
    }));

    const csv = toCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="student-${student._id}-report.csv"`);
    return res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function deleteStudentRecord(req, res, next) {
  try {
    const { studentId } = req.params;
    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const [files, voices] = await Promise.all([
      UploadedFile.find({ studentId }).select('+storagePath'),
      VoiceRecording.find({ studentId }).select('+storagePath'),
    ]);

    for (const f of files) {
      await removeStoredFile(f);
    }
    for (const v of voices) {
      await removeStoredFile(v);
    }

    await Promise.all([
      StudentResponse.deleteMany({ studentId }),
      SurveySubmission.deleteMany({ studentId }),
      UploadedFile.deleteMany({ studentId }),
      VoiceRecording.deleteMany({ studentId }),
      Student.deleteOne({ _id: studentId }),
    ]);

    res.json({ ok: true, message: 'Student record and all associated media deleted permanently.' });
  } catch (err) {
    next(err);
  }
}
