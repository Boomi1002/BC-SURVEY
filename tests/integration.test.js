import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/db.js';
import { ensureInitialSeed } from '../src/services/seedService.js';
import { ensureStorageDirs } from '../src/services/storageService.js';
import { createApp } from '../src/app.js';
import { getApplicableSectionsAndQuestions } from '../src/services/conditionalEngine.js';
import { env } from '../src/config/env.js';

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/stu_survey_platform_test';

let server;
let baseUrl;
let adminCookie = '';

// Minimal valid 1x1 PNG buffer (signature + IHDR + IDAT + IEND)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
    '0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

const FAKE_WEBM_AUDIO = Buffer.concat([
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
  Buffer.from('mock-audio-stream-payload-for-testing-range-requests'),
]);

test.before(async () => {
  await ensureStorageDirs();
  await connectDatabase(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await ensureInitialSeed();

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('1. Conditional engine evaluates GATE vs Not-Learning rules accurately', async () => {
  const res = await fetch(`${baseUrl}/api/survey/active`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.survey.sections.length, 6);

  const gateView = getApplicableSectionsAndQuestions(
    data.survey.sections,
    data.survey.questions,
    { q_career_plans: ['gate'], q_focus_college_only: 'no' }
  );
  const gateKeys = new Set(gateView.visibleQuestions.map((q) => q.questionKey));
  assert.ok(gateKeys.has('q_gate_daily_hours'));
  assert.ok(gateKeys.has('q_gate_days_per_week'));
  assert.ok(!gateKeys.has('q_not_learning_blocker'));
  assert.ok(!gateKeys.has('q_college_study_time'));

  const notLearningView = getApplicableSectionsAndQuestions(
    data.survey.sections,
    data.survey.questions,
    { q_learning_activities: ['not_learning'], q_focus_college_only: 'yes' }
  );
  const nlKeys = new Set(notLearningView.visibleQuestions.map((q) => q.questionKey));
  assert.ok(nlKeys.has('q_not_learning_plan_start'));
  assert.ok(nlKeys.has('q_not_learning_blocker'));
  assert.ok(nlKeys.has('q_college_study_time'));
  assert.ok(!nlKeys.has('q_gate_daily_hours'));
});

test('2. Full Student End-to-End Flow: Personal Details, Conditional Answers, Screenshot, Voice, Summary, Telegram', async () => {
  // Personal Details validation
  const badStart = await fetch(`${baseUrl}/api/submissions/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'A', email: 'not-an-email', dateOfBirth: '' }),
  });
  assert.equal(badStart.status, 400);

  // Valid Start
  const startRes = await fetch(`${baseUrl}/api/submissions/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Ananya Sharma',
      email: 'ananya.sharma@college.edu',
      dateOfBirth: '2005-05-14',
    }),
  });
  assert.equal(startRes.status, 201);
  const session = await startRes.json();
  assert.ok(session.submissionId);
  assert.ok(session.sessionToken);

  // IDOR check: missing token rejected
  const unauthSave = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/responses`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers: {} }),
  });
  assert.equal(unauthSave.status, 401);

  // Save responses (Screen 03 + Screen 04 + Screen 05 answers + Screen 06 + Screen 07)
  const answers = {
    q_learning_activities: ['technical_skills', 'competitive_exams'],
    q_focus_college_only: 'no',
    q_learning_tech_skills: 'yes_actively',
    q_attending_online_courses: 'yes_regularly',
    q_preparing_competitive: 'yes_gate',
    q_working_projects: 'yes_building',
    q_career_plans: ['software_it', 'gate'],

    // Conditional GATE + Tech + Common Time Management (explicit 0 / No values must be accepted)
    q_gate_daily_hours: { hours: 0, minutes: 0, touched: true, none: true },
    q_gate_days_per_week: 0,
    q_gate_study_plan: 'no',
    q_tech_learning_time: { hours: 1, minutes: 30, touched: true },
    q_tech_practical_time: { hours: 0, minutes: 0, touched: true, none: true },
    q_tech_roadmap: 'yes',
    q_tm_daily_routine: 'most_days',
    q_tm_complete_tasks: 'no',
    q_tm_postpone: 'sometimes',
    q_tm_realistic_daily: { hours: 0, minutes: 0, touched: true, none: true },

    // Digital Wellbeing
    q_dw_phone_daily: { hours: 4, minutes: 15 },
    q_dw_social_daily: { hours: 1, minutes: 45 },
    q_dw_most_used_apps: ['instagram', 'youtube', 'whatsapp'],
    q_dw_check_studying: 'sometimes',
    q_dw_affect_productivity: 'somewhat',
    q_dw_tried_reducing: 'tried_relapsed',

    // Challenges
    q_ch_biggest_challenges: ['procrastination', 'social_media_distractions'],
    q_ch_know_where_start: 'somewhat',
    q_ch_struggle_tm: 'sometimes',
    q_ch_stay_consistent: 'yes',
    q_ch_lack_confidence: 'sometimes',
    q_ch_confused_career: 'no',
    q_ch_stop_halfway: 'sometimes',
    q_ch_phone_distraction: 'sometimes',
    q_ch_afraid_failure: 'no',
    q_ch_falling_behind: 'sometimes',
    q_ch_honest_problem: 'Balancing GATE prep with practical MERN stack projects.',

    // Expected Support
    q_sup_facilities: ['personal_career_roadmap', 'gate_preparation_guidance', 'placement_preparation'],
    q_sup_when_start: 'immediately',
    q_sup_weekly_hours: '15_to_25',
    q_sup_consistent_ready: 'yes_with_guidance',
  };

  const saveRes = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/responses`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-submission-token': session.sessionToken,
    },
    body: JSON.stringify({ answers, currentSectionKey: 'sec_digital_wellbeing' }),
  });
  assert.equal(saveRes.status, 200);

  // Resume check: restarting with same email restores answers
  const resumeRes = await fetch(`${baseUrl}/api/submissions/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Ananya Sharma',
      email: 'ananya.sharma@college.edu',
      dateOfBirth: '2005-05-14',
    }),
  });
  assert.equal(resumeRes.status, 201);
  const resumed = await resumeRes.json();
  assert.equal(resumed.submissionId, session.submissionId);
  assert.deepEqual(resumed.savedAnswers.q_career_plans, ['software_it', 'gate']);

  // Cannot complete before mandatory screenshot is uploaded
  const failComplete = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-submission-token': session.sessionToken,
    },
    body: JSON.stringify({}),
  });
  assert.equal(failComplete.status, 400);

  // Spoofed image upload rejected
  const badForm = new FormData();
  badForm.append('submissionId', session.submissionId);
  badForm.append('questionKey', 'q_dw_screenshot');
  badForm.append('file', new Blob([Buffer.from('not-a-png')], { type: 'image/png' }), 'fake.png');
  const badImgRes = await fetch(`${baseUrl}/api/uploads/screenshot`, {
    method: 'POST',
    headers: { 'x-submission-token': session.sessionToken },
    body: badForm,
  });
  assert.equal(badImgRes.status, 400);

  // Valid PNG screenshot upload
  const imgForm = new FormData();
  imgForm.append('submissionId', session.submissionId);
  imgForm.append('questionKey', 'q_dw_screenshot');
  imgForm.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'screen-time.png');
  const imgRes = await fetch(`${baseUrl}/api/uploads/screenshot`, {
    method: 'POST',
    headers: { 'x-submission-token': session.sessionToken },
    body: imgForm,
  });
  assert.equal(imgRes.status, 201);
  const uploadedImg = await imgRes.json();
  assert.ok(uploadedImg.fileId);

  // Voice upload requires consent
  const noConsentVoice = new FormData();
  noConsentVoice.append('submissionId', session.submissionId);
  noConsentVoice.append('questionKey', 'q_voice_recording');
  noConsentVoice.append('durationSeconds', '42');
  noConsentVoice.append('consentGiven', 'false');
  noConsentVoice.append('audio', new Blob([FAKE_WEBM_AUDIO], { type: 'audio/webm' }), 'voice.webm');
  const noConsentRes = await fetch(`${baseUrl}/api/uploads/voice`, {
    method: 'POST',
    headers: { 'x-submission-token': session.sessionToken },
    body: noConsentVoice,
  });
  assert.equal(noConsentRes.status, 400);

  // Valid Voice upload
  const voiceForm = new FormData();
  voiceForm.append('submissionId', session.submissionId);
  voiceForm.append('questionKey', 'q_voice_recording');
  voiceForm.append('durationSeconds', '42');
  voiceForm.append('consentGiven', 'true');
  voiceForm.append('audio', new Blob([FAKE_WEBM_AUDIO], { type: 'audio/webm' }), 'voice.webm');
  const voiceRes = await fetch(`${baseUrl}/api/uploads/voice`, {
    method: 'POST',
    headers: { 'x-submission-token': session.sessionToken },
    body: voiceForm,
  });
  assert.equal(voiceRes.status, 201);
  const uploadedVoice = await voiceRes.json();
  assert.ok(uploadedVoice.voiceRecordingId);

  // Complete assessment
  const completeRes = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-submission-token': session.sessionToken,
    },
    body: JSON.stringify({}),
  });
  assert.equal(completeRes.status, 200);
  const completed = await completeRes.json();
  assert.equal(completed.status, 'completed');
  assert.equal(completed.completionPercentage, 100);

  // Summary check
  const summaryRes = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/summary`, {
    headers: { 'x-submission-token': session.sessionToken },
  });
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.student.fullName, 'Ananya Sharma');
  assert.equal(summary.submission.completionPercentage, 100);

  // Telegram click check
  const tgRes = await fetch(`${baseUrl}/api/submissions/${session.submissionId}/telegram-click`, {
    method: 'POST',
    headers: { 'x-submission-token': session.sessionToken },
  });
  assert.equal(tgRes.status, 200);
  const tgData = await tgRes.json();
  assert.equal(tgData.telegramJoinClicked, true);
});

test('3. Admin Auth, Real Analytics, Protected Media Streaming, and Survey Builder Versioning', async () => {
  // Unauthenticated admin access blocked
  const unauthAdmin = await fetch(`${baseUrl}/api/admin/analytics/overview`);
  assert.equal(unauthAdmin.status, 401);

  // Login
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.adminSeedEmail,
      password: env.adminSeedPassword,
    }),
  });
  assert.equal(loginRes.status, 200);
  const setCookieHeader = loginRes.headers.get('set-cookie');
  assert.ok(setCookieHeader);
  adminCookie = setCookieHeader.split(';')[0];
  const loginBody = await loginRes.json();
  assert.ok(loginBody.token);

  // Verify Bearer token auth (used for cross-origin Netlify deployments)
  const bearerOverviewRes = await fetch(`${baseUrl}/api/admin/analytics/overview`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(bearerOverviewRes.status, 200);

  // Overview analytics reflect Ananya's completed record
  const ovRes = await fetch(`${baseUrl}/api/admin/analytics/overview`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(ovRes.status, 200);
  const ov = await ovRes.json();
  assert.equal(ov.kpis.totalStudents, 1);
  assert.equal(ov.kpis.completedAssessments, 1);
  assert.equal(ov.kpis.screenshotsCount, 1);
  assert.equal(ov.kpis.voiceRecordingsCount, 1);
  assert.equal(ov.kpis.telegramJoinClicks, 1);
  assert.equal(ov.kpis.telegramVerifiedCount, 0);

  // Students directory & profile
  const studentsRes = await fetch(`${baseUrl}/api/admin/students?search=Ananya`, {
    headers: { Cookie: adminCookie },
  });
  const studentsData = await studentsRes.json();
  assert.equal(studentsData.items.length, 1);
  const studentId = studentsData.items[0]._id;

  const profileRes = await fetch(`${baseUrl}/api/admin/students/${studentId}`, {
    headers: { Cookie: adminCookie },
  });
  const profile = await profileRes.json();
  assert.equal(profile.files.length, 1);
  assert.equal(profile.voiceRecordings.length, 1);

  // Protected screenshot & voice range streaming
  const fileId = profile.files[0]._id;
  const voiceId = profile.voiceRecordings[0]._id;

  const imgStream = await fetch(`${baseUrl}/api/admin/files/${fileId}/content`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(imgStream.status, 200);
  assert.equal(imgStream.headers.get('content-type'), 'image/png');

  const voiceRange = await fetch(`${baseUrl}/api/admin/voice/${voiceId}/stream`, {
    headers: { Cookie: adminCookie, Range: 'bytes=0-15' },
  });
  assert.equal(voiceRange.status, 206);

  // CSV export
  const csvRes = await fetch(`${baseUrl}/api/admin/students/export?format=csv`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Ananya Sharma'));

  // Survey Builder: cannot edit published directly, must use Draft
  const versionsRes = await fetch(`${baseUrl}/api/admin/survey/versions`, {
    headers: { Cookie: adminCookie },
  });
  const { versions } = await versionsRes.json();
  const pubVersion = versions.find((v) => v.status === 'published');

  const pubDetRes = await fetch(`${baseUrl}/api/admin/survey/versions/${pubVersion._id}`, {
    headers: { Cookie: adminCookie },
  });
  const pubDet = await pubDetRes.json();
  const pubCareerQ = pubDet.questions.find((q) => q.questionKey === 'q_career_plans');

  const mutatePubRes = await fetch(`${baseUrl}/api/admin/survey/questions/${pubCareerQ._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ title: 'Should fail on published' }),
  });
  assert.equal(mutatePubRes.status, 400);

  // Create Draft v2, edit question title, add a custom conditional question, and publish v2
  const draftRes = await fetch(`${baseUrl}/api/admin/survey/draft`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({}),
  });
  assert.equal(draftRes.status, 201);
  const draft = await draftRes.json();
  assert.equal(draft.version.versionNumber, 2);

  const draftCareerQ = draft.questions.find((q) => q.questionKey === 'q_career_plans');
  const editQRes = await fetch(`${baseUrl}/api/admin/survey/questions/${draftCareerQ._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ title: 'Updated v2 Career Plans Question' }),
  });
  assert.equal(editQRes.status, 200);

  const draftSection = draft.sections[0];
  const addQRes = await fetch(
    `${baseUrl}/api/admin/survey/sections/${draftSection._id}/questions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Custom Portfolio Link',
        type: 'text',
        isRequired: false,
        conditionalLogic: {
          enabled: true,
          combinator: 'AND',
          rules: [{ sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'software_it' }],
        },
      }),
    }
  );
  assert.equal(addQRes.status, 201);

  const publishRes = await fetch(
    `${baseUrl}/api/admin/survey/versions/${draft.version._id}/publish`,
    {
      method: 'POST',
      headers: { Cookie: adminCookie },
    }
  );
  assert.equal(publishRes.status, 200);

  // Verify active survey is now v2 with updated title
  const activeV2Res = await fetch(`${baseUrl}/api/survey/active`);
  const activeV2 = await activeV2Res.json();
  assert.equal(activeV2.survey.versionNumber, 2);
  const v2CareerQ = activeV2.survey.questions.find((q) => q.questionKey === 'q_career_plans');
  assert.equal(v2CareerQ.title, 'Updated v2 Career Plans Question');

  // CRITICAL: Verify Ananya's historical submission STILL shows original v1 title snapshot!
  const histProfileRes = await fetch(`${baseUrl}/api/admin/students/${studentId}`, {
    headers: { Cookie: adminCookie },
  });
  const histProfile = await histProfileRes.json();
  const histResponses = histProfile.submissions[0].sections.flatMap((s) => s.responses);
  const histCareerResp = histResponses.find((r) => r.questionKey === 'q_career_plans');
  assert.equal(histCareerResp.questionTitleSnapshot, 'What are your current plans for your future career?');

  // Delete student record cleans up DB + files
  const delRes = await fetch(`${baseUrl}/api/admin/students/${studentId}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie },
  });
  assert.equal(delRes.status, 200);
});
