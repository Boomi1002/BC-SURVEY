import { Student } from '../models/Student.js';
import { SurveySubmission } from '../models/SurveySubmission.js';
import { StudentResponse } from '../models/StudentResponse.js';
import { UploadedFile } from '../models/UploadedFile.js';
import { VoiceRecording } from '../models/VoiceRecording.js';

function formatDistribution(countsMap, totalRespondents) {
  return Object.entries(countsMap)
    .map(([label, count]) => ({
      label,
      count,
      percentage: totalRespondents > 0 ? Math.round((count / totalRespondents) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

async function getTagResponses(tag, fallbackQuestionKey = null) {
  const query = fallbackQuestionKey
    ? { $or: [{ analyticsTagSnapshot: tag }, { questionKey: fallbackQuestionKey }] }
    : { analyticsTagSnapshot: tag };

  return StudentResponse.find(query)
    .select('submissionId studentId answerValue answerLabelsSnapshot answeredAt')
    .lean();
}

function summarizeChoiceResponses(responses) {
  const counts = {};
  let validCount = 0;

  for (const r of responses) {
    const labels =
      Array.isArray(r.answerLabelsSnapshot) && r.answerLabelsSnapshot.length > 0
        ? r.answerLabelsSnapshot
        : Array.isArray(r.answerValue)
          ? r.answerValue.map(String)
          : r.answerValue !== null && r.answerValue !== undefined && String(r.answerValue).trim() !== ''
            ? [String(r.answerValue)]
            : [];

    if (labels.length === 0) continue;
    validCount += 1;

    for (const lbl of labels) {
      counts[lbl] = (counts[lbl] || 0) + 1;
    }
  }

  return {
    totalRespondents: validCount,
    items: formatDistribution(counts, validCount),
  };
}

function summarizeDurationResponses(responses) {
  const buckets = {
    'No (0 mins)': 0,
    'Under 1 hr': 0,
    '1 - 2 hrs': 0,
    '2 - 4 hrs': 0,
    '4 - 6 hrs': 0,
    '6+ hrs': 0,
  };
  let totalMinutes = 0;
  let validCount = 0;

  for (const r of responses) {
    const val = r.answerValue;
    if (!val || typeof val !== 'object') continue;
    const mins = (Number(val.hours) || 0) * 60 + (Number(val.minutes) || 0);
    if (Number.isNaN(mins)) continue;
    validCount += 1;
    totalMinutes += mins;

    if (mins === 0) buckets['No (0 mins)'] += 1;
    else if (mins < 60) buckets['Under 1 hr'] += 1;
    else if (mins < 120) buckets['1 - 2 hrs'] += 1;
    else if (mins < 240) buckets['2 - 4 hrs'] += 1;
    else if (mins < 360) buckets['4 - 6 hrs'] += 1;
    else buckets['6+ hrs'] += 1;
  }

  const avgMinutes = validCount > 0 ? Math.round(totalMinutes / validCount) : 0;
  return {
    totalRespondents: validCount,
    averageMinutes: avgMinutes,
    averageFormatted: `${Math.floor(avgMinutes / 60)}h ${avgMinutes % 60}m`,
    buckets: Object.entries(buckets).map(([label, count]) => ({
      label,
      count,
      percentage: validCount > 0 ? Math.round((count / validCount) * 100) : 0,
    })),
  };
}

async function summarizeTextResponses(tag, fallbackQuestionKey = null) {
  const query = fallbackQuestionKey
    ? { $or: [{ analyticsTagSnapshot: tag }, { questionKey: fallbackQuestionKey }] }
    : { analyticsTagSnapshot: tag };

  const docs = await StudentResponse.find(query)
    .populate('studentId', 'fullName email')
    .sort({ answeredAt: -1 })
    .limit(100)
    .lean();

  return docs
    .filter((d) => typeof d.answerValue === 'string' && d.answerValue.trim().length > 0)
    .map((d) => ({
      responseId: d._id,
      submissionId: d.submissionId,
      studentId: d.studentId?._id || null,
      studentName: d.studentId?.fullName || 'Unknown Student',
      studentEmail: d.studentId?.email || '',
      text: d.answerValue.trim(),
      answeredAt: d.answeredAt,
    }));
}

export async function getOverviewAnalytics() {
  const [
    totalStudents,
    totalSubmissions,
    completedAssessments,
    incompleteAssessments,
    voiceRecordingsCount,
    screenshotsCount,
    telegramJoinClicks,
    telegramVerifiedCount,
    recentSubmissions,
    careerResponses,
    learningResponses,
    challengeResponses,
    supportResponses,
    phoneResponses,
    socialResponses,
    topAppsResponses,
    realisticTimeResponses,
    honestStatements,
  ] = await Promise.all([
    Student.countDocuments(),
    SurveySubmission.countDocuments(),
    SurveySubmission.countDocuments({ status: 'completed' }),
    SurveySubmission.countDocuments({ status: 'in_progress' }),
    VoiceRecording.countDocuments({ status: 'active' }),
    UploadedFile.countDocuments({ category: 'screenshot', status: 'active' }),
    SurveySubmission.countDocuments({ telegramJoinClicked: true }),
    SurveySubmission.countDocuments({ telegramMembershipVerified: true }),
    SurveySubmission.find()
      .populate('studentId', 'fullName email')
      .sort({ updatedAt: -1 })
      .limit(8)
      .lean(),
    getTagResponses('career_plans', 'q_career_plans'),
    getTagResponses('learning_activities', 'q_learning_activities'),
    getTagResponses('challenges', 'q_ch_biggest_challenges'),
    getTagResponses('expected_support', 'q_sup_facilities'),
    getTagResponses('daily_phone_hours', 'q_dw_phone_daily'),
    getTagResponses('social_media_hours', 'q_dw_social_daily'),
    getTagResponses('most_used_apps', 'q_dw_most_used_apps'),
    getTagResponses('realistic_career_time', 'q_tm_realistic_daily'),
    summarizeTextResponses('honest_problem_statement', 'q_ch_honest_problem'),
  ]);

  const phoneSummary = summarizeDurationResponses(phoneResponses);
  const socialSummary = summarizeDurationResponses(socialResponses);
  const careerTimeSummary = summarizeDurationResponses(realisticTimeResponses);
  const topAppsSummary = summarizeChoiceResponses(topAppsResponses);

  return {
    kpis: {
      totalStudents,
      totalSubmissions,
      completedAssessments,
      incompleteAssessments,
      completionRate:
        totalSubmissions > 0 ? Math.round((completedAssessments / totalSubmissions) * 100) : 0,
      voiceRecordingsCount,
      screenshotsCount,
      telegramJoinClicks,
      telegramVerifiedCount,
    },
    careerInterestDistribution: summarizeChoiceResponses(careerResponses),
    currentLearningStatus: summarizeChoiceResponses(learningResponses),
    topChallenges: summarizeChoiceResponses(challengeResponses),
    expectedSupport: summarizeChoiceResponses(supportResponses),
    wellbeingSnapshot: {
      avgPhoneTime: phoneSummary.averageFormatted,
      avgSocialTime: socialSummary.averageFormatted,
      avgCareerTime: careerTimeSummary.averageFormatted,
      topApps: topAppsSummary.items.slice(0, 5),
    },
    recentReflections: honestStatements.slice(0, 4),
    recentSubmissions: recentSubmissions.map((sub) => ({
      _id: sub._id,
      studentId: sub.studentId?._id || null,
      studentName: sub.studentId?.fullName || 'Unknown',
      studentEmail: sub.studentId?.email || '',
      status: sub.status,
      completionPercentage: sub.completionPercentage,
      telegramJoinClicked: sub.telegramJoinClicked,
      completedAt: sub.completedAt,
      updatedAt: sub.updatedAt,
    })),
  };
}

export async function getCareerAnalytics() {
  const [careerPlans, competitivePrep, confusedCareer, collegeOnly] = await Promise.all([
    getTagResponses('career_plans', 'q_career_plans'),
    getTagResponses('competitive_prep', 'q_preparing_competitive'),
    getTagResponses('confused_career', 'q_ch_confused_career'),
    getTagResponses('college_only', 'q_focus_college_only'),
  ]);

  return {
    careerPlans: summarizeChoiceResponses(careerPlans),
    competitivePrep: summarizeChoiceResponses(competitivePrep),
    careerConfusion: summarizeChoiceResponses(confusedCareer),
    collegeOnlyFocus: summarizeChoiceResponses(collegeOnly),
  };
}

export async function getLearningAnalytics() {
  const [
    learningActivities,
    collegeOnly,
    technicalLearning,
    onlineCourses,
    competitivePrep,
    workingProjects,
    techRoadmap,
  ] = await Promise.all([
    getTagResponses('learning_activities', 'q_learning_activities'),
    getTagResponses('college_only', 'q_focus_college_only'),
    getTagResponses('technical_learning', 'q_learning_tech_skills'),
    getTagResponses('online_courses', 'q_attending_online_courses'),
    getTagResponses('competitive_prep', 'q_preparing_competitive'),
    getTagResponses('working_projects', 'q_working_projects'),
    getTagResponses('tech_roadmap', 'q_tech_roadmap'),
  ]);

  return {
    learningActivities: summarizeChoiceResponses(learningActivities),
    collegeOnly: summarizeChoiceResponses(collegeOnly),
    technicalLearning: summarizeChoiceResponses(technicalLearning),
    onlineCourses: summarizeChoiceResponses(onlineCourses),
    competitivePrep: summarizeChoiceResponses(competitivePrep),
    workingProjects: summarizeChoiceResponses(workingProjects),
    techRoadmap: summarizeChoiceResponses(techRoadmap),
  };
}

export async function getTimeManagementAnalytics() {
  const [
    dailyRoutine,
    completeTasks,
    postponeActivities,
    realisticCareerTime,
    gateDailyHours,
    techLearningTime,
    techPracticalTime,
    govtPrepTime,
    collegeStudyTime,
    gateStudyPlan,
    notLearningBlockers,
  ] = await Promise.all([
    getTagResponses('daily_routine', 'q_tm_daily_routine'),
    getTagResponses('complete_tasks', 'q_tm_complete_tasks'),
    getTagResponses('postpone_activities', 'q_tm_postpone'),
    getTagResponses('realistic_career_time', 'q_tm_realistic_daily'),
    getTagResponses('gate_daily_hours', 'q_gate_daily_hours'),
    getTagResponses('tech_learning_time', 'q_tech_learning_time'),
    getTagResponses('tech_practical_time', 'q_tech_practical_time'),
    getTagResponses('govt_prep_time', 'q_govt_prep_time'),
    getTagResponses('college_study_time', 'q_college_study_time'),
    getTagResponses('gate_study_plan', 'q_gate_study_plan'),
    summarizeTextResponses('not_learning_blocker', 'q_not_learning_blocker'),
  ]);

  return {
    dailyRoutine: summarizeChoiceResponses(dailyRoutine),
    completeTasks: summarizeChoiceResponses(completeTasks),
    postponeActivities: summarizeChoiceResponses(postponeActivities),
    realisticCareerTime: summarizeDurationResponses(realisticCareerTime),
    branchDurations: {
      gateDailyHours: summarizeDurationResponses(gateDailyHours),
      techLearningTime: summarizeDurationResponses(techLearningTime),
      techPracticalTime: summarizeDurationResponses(techPracticalTime),
      govtPrepTime: summarizeDurationResponses(govtPrepTime),
      collegeStudyTime: summarizeDurationResponses(collegeStudyTime),
    },
    gateStudyPlan: summarizeChoiceResponses(gateStudyPlan),
    notLearningBlockers,
  };
}

export async function getDigitalWellbeingAnalytics() {
  const [
    dailyPhoneHours,
    socialMediaHours,
    mostUsedApps,
    phoneWhileStudying,
    socialMediaImpact,
    triedReducing,
    screenshotsUploaded,
  ] = await Promise.all([
    getTagResponses('daily_phone_hours', 'q_dw_phone_daily'),
    getTagResponses('social_media_hours', 'q_dw_social_daily'),
    getTagResponses('most_used_apps', 'q_dw_most_used_apps'),
    getTagResponses('phone_while_studying', 'q_dw_check_studying'),
    getTagResponses('social_media_impact', 'q_dw_affect_productivity'),
    getTagResponses('tried_reducing_screen_time', 'q_dw_tried_reducing'),
    UploadedFile.countDocuments({ category: 'screenshot', status: 'active' }),
  ]);

  return {
    dailyPhoneHours: summarizeDurationResponses(dailyPhoneHours),
    socialMediaHours: summarizeDurationResponses(socialMediaHours),
    mostUsedApps: summarizeChoiceResponses(mostUsedApps),
    phoneWhileStudying: summarizeChoiceResponses(phoneWhileStudying),
    socialMediaImpact: summarizeChoiceResponses(socialMediaImpact),
    triedReducing: summarizeChoiceResponses(triedReducing),
    screenshotsUploaded,
  };
}

export async function getChallengesAnalytics() {
  const [
    challenges,
    knowWhereStart,
    struggleTimeManagement,
    difficultyConsistency,
    lackConfidence,
    confusedCareer,
    stopHalfway,
    phoneDistraction,
    afraidFailure,
    fallingBehind,
    honestProblemStatements,
    preventingGoalsTexts,
  ] = await Promise.all([
    getTagResponses('challenges', 'q_ch_biggest_challenges'),
    getTagResponses('know_where_start', 'q_ch_know_where_start'),
    getTagResponses('struggle_time_management', 'q_ch_struggle_tm'),
    getTagResponses('difficulty_consistency', 'q_ch_stay_consistent'),
    getTagResponses('lack_confidence', 'q_ch_lack_confidence'),
    getTagResponses('confused_career', 'q_ch_confused_career'),
    getTagResponses('stop_halfway', 'q_ch_stop_halfway'),
    getTagResponses('phone_distraction', 'q_ch_phone_distraction'),
    getTagResponses('afraid_failure', 'q_ch_afraid_failure'),
    getTagResponses('falling_behind', 'q_ch_falling_behind'),
    summarizeTextResponses('honest_problem_statement', 'q_ch_honest_problem'),
    summarizeTextResponses('preventing_goals', 'q_ch_preventing_goals'),
  ]);

  return {
    challenges: summarizeChoiceResponses(challenges),
    indicators: {
      knowWhereStart: summarizeChoiceResponses(knowWhereStart),
      struggleTimeManagement: summarizeChoiceResponses(struggleTimeManagement),
      difficultyConsistency: summarizeChoiceResponses(difficultyConsistency),
      lackConfidence: summarizeChoiceResponses(lackConfidence),
      confusedCareer: summarizeChoiceResponses(confusedCareer),
      stopHalfway: summarizeChoiceResponses(stopHalfway),
      phoneDistraction: summarizeChoiceResponses(phoneDistraction),
      afraidFailure: summarizeChoiceResponses(afraidFailure),
      fallingBehind: summarizeChoiceResponses(fallingBehind),
    },
    honestProblemStatements,
    preventingGoalsTexts,
  };
}

export async function getExpectedSupportAnalytics() {
  const [expectedSupport, startTimeline, weeklyDedication, consistencyReadiness, supportNotes] =
    await Promise.all([
      getTagResponses('expected_support', 'q_sup_facilities'),
      getTagResponses('start_timeline', 'q_sup_when_start'),
      getTagResponses('weekly_dedication', 'q_sup_weekly_hours'),
      getTagResponses('consistency_readiness', 'q_sup_consistent_ready'),
      summarizeTextResponses('support_notes', 'q_sup_final_notes'),
    ]);

  return {
    expectedSupport: summarizeChoiceResponses(expectedSupport),
    startTimeline: summarizeChoiceResponses(startTimeline),
    weeklyDedication: summarizeChoiceResponses(weeklyDedication),
    consistencyReadiness: summarizeChoiceResponses(consistencyReadiness),
    supportNotes,
  };
}

export async function getTelegramAnalytics() {
  const [totalSubmissions, completedSubmissions, clickedSubmissions, verifiedSubmissions, clickRecords] =
    await Promise.all([
      SurveySubmission.countDocuments(),
      SurveySubmission.countDocuments({ status: 'completed' }),
      SurveySubmission.countDocuments({ telegramJoinClicked: true }),
      SurveySubmission.countDocuments({ telegramMembershipVerified: true }),
      SurveySubmission.find({
        $or: [{ telegramJoinClicked: true }, { telegramMembershipVerified: true }],
      })
        .populate('studentId', 'fullName email')
        .sort({ telegramJoinClickedAt: -1, updatedAt: -1 })
        .lean(),
    ]);

  return {
    summary: {
      totalSubmissions,
      completedSubmissions,
      joinButtonClicks: clickedSubmissions,
      verifiedMemberships: verifiedSubmissions,
      clickThroughRate:
        completedSubmissions > 0 ? Math.round((clickedSubmissions / completedSubmissions) * 100) : 0,
    },
    records: clickRecords.map((sub) => ({
      submissionId: sub._id,
      studentId: sub.studentId?._id || null,
      studentName: sub.studentId?.fullName || 'Unknown',
      studentEmail: sub.studentId?.email || '',
      submissionStatus: sub.status,
      telegramJoinClicked: sub.telegramJoinClicked,
      telegramJoinClickedAt: sub.telegramJoinClickedAt,
      telegramMembershipVerified: sub.telegramMembershipVerified,
      telegramVerifiedAt: sub.telegramVerifiedAt,
      telegramNotes: sub.telegramNotes || '',
    })),
  };
}
