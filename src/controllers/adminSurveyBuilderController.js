import crypto from 'crypto';
import { SurveyVersion } from '../models/SurveyVersion.js';
import { SurveySection } from '../models/SurveySection.js';
import { SurveyQuestion, QUESTION_TYPES } from '../models/SurveyQuestion.js';

function genKey(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

async function ensureDraftEditable(versionId) {
  const version = await SurveyVersion.findById(versionId);
  if (!version) {
    const err = new Error('Survey version not found.');
    err.status = 404;
    throw err;
  }
  if (version.status !== 'draft') {
    const err = new Error(
      'Published and archived versions are immutable to preserve historical responses. Create or open a Draft version to make changes.'
    );
    err.status = 400;
    throw err;
  }
  return version;
}

export async function listVersions(_req, res, next) {
  try {
    const versions = await SurveyVersion.find().sort({ versionNumber: -1 }).lean();
    const enriched = await Promise.all(
      versions.map(async (v) => {
        const [sectionCount, questionCount] = await Promise.all([
          SurveySection.countDocuments({ surveyVersionId: v._id }),
          SurveyQuestion.countDocuments({ surveyVersionId: v._id }),
        ]);
        return { ...v, sectionCount, questionCount };
      })
    );
    res.json({ versions: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getVersionDetail(req, res, next) {
  try {
    const { versionId } = req.params;
    const version = await SurveyVersion.findById(versionId).lean();
    if (!version) {
      return res.status(404).json({ error: 'Survey version not found.' });
    }

    const [sections, questions] = await Promise.all([
      SurveySection.find({ surveyVersionId: version._id }).sort({ order: 1 }).lean(),
      SurveyQuestion.find({ surveyVersionId: version._id }).sort({ order: 1 }).lean(),
    ]);

    res.json({ version, sections, questions });
  } catch (err) {
    next(err);
  }
}

export async function createOrGetDraft(req, res, next) {
  try {
    const existingDraft = await SurveyVersion.findOne({ status: 'draft' }).sort({
      versionNumber: -1,
    });
    if (existingDraft && req.body?.forceNew !== true) {
      const [sections, questions] = await Promise.all([
        SurveySection.find({ surveyVersionId: existingDraft._id }).sort({ order: 1 }).lean(),
        SurveyQuestion.find({ surveyVersionId: existingDraft._id }).sort({ order: 1 }).lean(),
      ]);
      return res.json({ version: existingDraft, sections, questions, reused: true });
    }

    const latestVersion = await SurveyVersion.findOne().sort({ versionNumber: -1 }).lean();
    const sourceVersionId = req.body?.sourceVersionId || latestVersion?._id;
    const nextNumber = (latestVersion?.versionNumber || 0) + 1;

    const draft = await SurveyVersion.create({
      versionNumber: nextNumber,
      title: req.body?.title || latestVersion?.title || 'Student Career Self-Discovery Survey',
      description: req.body?.description || latestVersion?.description || '',
      status: 'draft',
      createdBy: req.admin._id,
    });

    if (sourceVersionId) {
      const [srcSections, srcQuestions] = await Promise.all([
        SurveySection.find({ surveyVersionId: sourceVersionId }).sort({ order: 1 }).lean(),
        SurveyQuestion.find({ surveyVersionId: sourceVersionId }).sort({ order: 1 }).lean(),
      ]);

      const sectionIdMap = new Map();
      for (const sec of srcSections) {
        const createdSec = await SurveySection.create({
          surveyVersionId: draft._id,
          sectionKey: sec.sectionKey,
          order: sec.order,
          title: sec.title,
          subtitle: sec.subtitle,
          description: sec.description,
          screenType: sec.screenType,
          isEnabled: sec.isEnabled,
          conditionalLogic: sec.conditionalLogic,
        });
        sectionIdMap.set(String(sec._id), createdSec._id);
      }

      if (srcQuestions.length > 0) {
        await SurveyQuestion.insertMany(
          srcQuestions.map((q) => ({
            surveyVersionId: draft._id,
            sectionId: sectionIdMap.get(String(q.sectionId)),
            sectionKey: q.sectionKey,
            questionKey: q.questionKey,
            order: q.order,
            groupLabel: q.groupLabel,
            title: q.title,
            description: q.description,
            placeholder: q.placeholder,
            type: q.type,
            isRequired: q.isRequired,
            isEnabled: q.isEnabled,
            options: q.options,
            validation: q.validation,
            conditionalLogic: q.conditionalLogic,
            analyticsTag: q.analyticsTag,
          }))
        );
      }
    }

    const [sections, questions] = await Promise.all([
      SurveySection.find({ surveyVersionId: draft._id }).sort({ order: 1 }).lean(),
      SurveyQuestion.find({ surveyVersionId: draft._id }).sort({ order: 1 }).lean(),
    ]);

    res.status(201).json({ version: draft, sections, questions, reused: false });
  } catch (err) {
    next(err);
  }
}

export async function publishVersion(req, res, next) {
  try {
    const { versionId } = req.params;
    const draft = await ensureDraftEditable(versionId);

    const enabledSections = await SurveySection.countDocuments({
      surveyVersionId: draft._id,
      isEnabled: true,
    });
    if (enabledSections === 0) {
      return res
        .status(400)
        .json({ error: 'Cannot publish a survey with zero enabled sections.' });
    }

    await SurveyVersion.updateMany({ status: 'published' }, { $set: { status: 'archived' } });

    draft.status = 'published';
    draft.publishedAt = new Date();
    await draft.save();

    res.json({ version: draft });
  } catch (err) {
    next(err);
  }
}

export async function updateVersionMeta(req, res, next) {
  try {
    const { versionId } = req.params;
    const draft = await ensureDraftEditable(versionId);
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      draft.title = req.body.title.trim();
    }
    if (typeof req.body?.description === 'string') {
      draft.description = req.body.description.trim();
    }
    await draft.save();
    res.json({ version: draft });
  } catch (err) {
    next(err);
  }
}

export async function createSection(req, res, next) {
  try {
    const { versionId } = req.params;
    await ensureDraftEditable(versionId);

    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Section title is required.' });
    }

    const count = await SurveySection.countDocuments({ surveyVersionId: versionId });
    const section = await SurveySection.create({
      surveyVersionId: versionId,
      sectionKey: genKey('sec'),
      order: count + 1,
      title,
      subtitle: String(req.body?.subtitle || '').trim(),
      description: String(req.body?.description || '').trim(),
      screenType: ['standard', 'digital_wellbeing', 'voice_recording'].includes(req.body?.screenType)
        ? req.body.screenType
        : 'standard',
      isEnabled: req.body?.isEnabled !== false,
      conditionalLogic: req.body?.conditionalLogic || { enabled: false, combinator: 'AND', rules: [] },
    });

    res.status(201).json({ section });
  } catch (err) {
    next(err);
  }
}

export async function updateSection(req, res, next) {
  try {
    const { sectionId } = req.params;
    const section = await SurveySection.findById(sectionId);
    if (!section) return res.status(404).json({ error: 'Section not found.' });

    await ensureDraftEditable(section.surveyVersionId);

    const fields = ['title', 'subtitle', 'description', 'screenType', 'isEnabled', 'conditionalLogic'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        section[f] = req.body[f];
      }
    }
    await section.save();
    res.json({ section });
  } catch (err) {
    next(err);
  }
}

export async function deleteSection(req, res, next) {
  try {
    const { sectionId } = req.params;
    const section = await SurveySection.findById(sectionId);
    if (!section) return res.status(404).json({ error: 'Section not found.' });

    await ensureDraftEditable(section.surveyVersionId);
    await SurveyQuestion.deleteMany({ sectionId: section._id });
    await SurveySection.deleteOne({ _id: section._id });

    // Re-normalize orders
    const remaining = await SurveySection.find({ surveyVersionId: section.surveyVersionId }).sort({
      order: 1,
    });
    await Promise.all(
      remaining.map((s, idx) => {
        s.order = idx + 1;
        return s.save();
      })
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function duplicateSection(req, res, next) {
  try {
    const { sectionId } = req.params;
    const original = await SurveySection.findById(sectionId).lean();
    if (!original) return res.status(404).json({ error: 'Section not found.' });

    await ensureDraftEditable(original.surveyVersionId);
    const count = await SurveySection.countDocuments({ surveyVersionId: original.surveyVersionId });

    const newSection = await SurveySection.create({
      surveyVersionId: original.surveyVersionId,
      sectionKey: genKey('sec'),
      order: count + 1,
      title: `${original.title} (Copy)`,
      subtitle: original.subtitle,
      description: original.description,
      screenType: original.screenType,
      isEnabled: original.isEnabled,
      conditionalLogic: original.conditionalLogic,
    });

    const origQuestions = await SurveyQuestion.find({ sectionId: original._id })
      .sort({ order: 1 })
      .lean();
    if (origQuestions.length > 0) {
      await SurveyQuestion.insertMany(
        origQuestions.map((q) => ({
          surveyVersionId: original.surveyVersionId,
          sectionId: newSection._id,
          sectionKey: newSection.sectionKey,
          questionKey: genKey('q'),
          order: q.order,
          groupLabel: q.groupLabel,
          title: q.title,
          description: q.description,
          placeholder: q.placeholder,
          type: q.type,
          isRequired: q.isRequired,
          isEnabled: q.isEnabled,
          options: q.options,
          validation: q.validation,
          conditionalLogic: q.conditionalLogic,
          analyticsTag: '',
        }))
      );
    }

    const clonedQuestions = await SurveyQuestion.find({ sectionId: newSection._id })
      .sort({ order: 1 })
      .lean();

    res.status(201).json({ section: newSection, questions: clonedQuestions });
  } catch (err) {
    next(err);
  }
}

export async function reorderSections(req, res, next) {
  try {
    const { versionId } = req.params;
    await ensureDraftEditable(versionId);
    const orderedIds = Array.isArray(req.body?.sectionIds) ? req.body.sectionIds : [];

    await Promise.all(
      orderedIds.map((id, idx) =>
        SurveySection.updateOne({ _id: id, surveyVersionId: versionId }, { $set: { order: idx + 1 } })
      )
    );

    const sections = await SurveySection.find({ surveyVersionId: versionId }).sort({ order: 1 }).lean();
    res.json({ sections });
  } catch (err) {
    next(err);
  }
}

function normalizeOptions(options = []) {
  return options.map((opt, idx) => {
    const label = String(opt.label || `Option ${idx + 1}`).trim();
    const value =
      String(opt.value || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || `opt_${idx + 1}`;
    return {
      optionId: opt.optionId || genKey('opt'),
      label,
      value,
      order: idx + 1,
      isEnabled: opt.isEnabled !== false,
    };
  });
}

export async function createQuestion(req, res, next) {
  try {
    const { sectionId } = req.params;
    const section = await SurveySection.findById(sectionId);
    if (!section) return res.status(404).json({ error: 'Section not found.' });

    await ensureDraftEditable(section.surveyVersionId);

    const title = String(req.body?.title || '').trim();
    const type = req.body?.type;
    if (!title) return res.status(400).json({ error: 'Question title is required.' });
    if (!QUESTION_TYPES.includes(type)) {
      return res.status(400).json({ error: 'Invalid question type.' });
    }

    const count = await SurveyQuestion.countDocuments({ sectionId: section._id });
    const question = await SurveyQuestion.create({
      surveyVersionId: section.surveyVersionId,
      sectionId: section._id,
      sectionKey: section.sectionKey,
      questionKey: genKey('q'),
      order: count + 1,
      groupLabel: String(req.body?.groupLabel || '').trim(),
      title,
      description: String(req.body?.description || '').trim(),
      placeholder: String(req.body?.placeholder || '').trim(),
      type,
      isRequired: Boolean(req.body?.isRequired),
      isEnabled: req.body?.isEnabled !== false,
      options: normalizeOptions(req.body?.options || []),
      validation: req.body?.validation || {},
      conditionalLogic: req.body?.conditionalLogic || { enabled: false, combinator: 'AND', rules: [] },
      analyticsTag: String(req.body?.analyticsTag || '').trim(),
    });

    res.status(201).json({ question });
  } catch (err) {
    next(err);
  }
}

export async function updateQuestion(req, res, next) {
  try {
    const { questionId } = req.params;
    const question = await SurveyQuestion.findById(questionId);
    if (!question) return res.status(404).json({ error: 'Question not found.' });

    await ensureDraftEditable(question.surveyVersionId);

    if (req.body?.type !== undefined) {
      if (!QUESTION_TYPES.includes(req.body.type)) {
        return res.status(400).json({ error: 'Invalid question type.' });
      }
      question.type = req.body.type;
    }

    const updatable = [
      'groupLabel',
      'title',
      'description',
      'placeholder',
      'isRequired',
      'isEnabled',
      'validation',
      'conditionalLogic',
      'analyticsTag',
    ];

    for (const f of updatable) {
      if (req.body[f] !== undefined) {
        question[f] = req.body[f];
      }
    }

    if (Array.isArray(req.body?.options)) {
      question.options = normalizeOptions(req.body.options);
    }

    await question.save();
    res.json({ question });
  } catch (err) {
    next(err);
  }
}

export async function deleteQuestion(req, res, next) {
  try {
    const { questionId } = req.params;
    const question = await SurveyQuestion.findById(questionId);
    if (!question) return res.status(404).json({ error: 'Question not found.' });

    await ensureDraftEditable(question.surveyVersionId);
    await SurveyQuestion.deleteOne({ _id: question._id });

    const remaining = await SurveyQuestion.find({ sectionId: question.sectionId }).sort({
      order: 1,
    });
    await Promise.all(
      remaining.map((q, idx) => {
        q.order = idx + 1;
        return q.save();
      })
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function duplicateQuestion(req, res, next) {
  try {
    const { questionId } = req.params;
    const orig = await SurveyQuestion.findById(questionId).lean();
    if (!orig) return res.status(404).json({ error: 'Question not found.' });

    await ensureDraftEditable(orig.surveyVersionId);
    const count = await SurveyQuestion.countDocuments({ sectionId: orig.sectionId });

    const cloned = await SurveyQuestion.create({
      surveyVersionId: orig.surveyVersionId,
      sectionId: orig.sectionId,
      sectionKey: orig.sectionKey,
      questionKey: genKey('q'),
      order: count + 1,
      groupLabel: orig.groupLabel,
      title: `${orig.title} (Copy)`,
      description: orig.description,
      placeholder: orig.placeholder,
      type: orig.type,
      isRequired: orig.isRequired,
      isEnabled: orig.isEnabled,
      options: orig.options,
      validation: orig.validation,
      conditionalLogic: orig.conditionalLogic,
      analyticsTag: '',
    });

    res.status(201).json({ question: cloned });
  } catch (err) {
    next(err);
  }
}

export async function reorderQuestions(req, res, next) {
  try {
    const { sectionId } = req.params;
    const section = await SurveySection.findById(sectionId);
    if (!section) return res.status(404).json({ error: 'Section not found.' });

    await ensureDraftEditable(section.surveyVersionId);
    const orderedIds = Array.isArray(req.body?.questionIds) ? req.body.questionIds : [];

    await Promise.all(
      orderedIds.map((id, idx) =>
        SurveyQuestion.updateOne(
          { _id: id, sectionId: section._id },
          { $set: { order: idx + 1 } }
        )
      )
    );

    const questions = await SurveyQuestion.find({ sectionId: section._id }).sort({ order: 1 }).lean();
    res.json({ questions });
  } catch (err) {
    next(err);
  }
}
