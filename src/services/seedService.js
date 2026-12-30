import { Admin } from '../models/Admin.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { SurveyVersion } from '../models/SurveyVersion.js';
import { SurveySection } from '../models/SurveySection.js';
import { SurveyQuestion } from '../models/SurveyQuestion.js';
import { env } from '../config/env.js';

function makeOptions(items) {
  return items.map((item, idx) => {
    if (typeof item === 'string') {
      const slug = item
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      return {
        optionId: `opt_${slug}_${idx + 1}`,
        label: item,
        value: slug,
        order: idx + 1,
        isEnabled: true,
      };
    }
    return {
      optionId: item.optionId || `opt_${item.value}_${idx + 1}`,
      label: item.label,
      value: item.value,
      order: idx + 1,
      isEnabled: true,
    };
  });
}

export function buildCanonicalSurveyTemplate() {
  const sections = [
    {
      sectionKey: 'sec_current_position',
      order: 1,
      title: 'Where Are You Right Now?',
      subtitle: 'Understanding your current learning activities and future direction.',
      description:
        'Select what honestly reflects your situation today. Remember, there are no right or wrong answers.',
      screenType: 'standard',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
    {
      sectionKey: 'sec_time_management',
      order: 2,
      title: 'How Do You Spend Your Time?',
      subtitle: 'Personalized questions tailored to your current activities and plans.',
      description:
        'These questions adapt automatically based on what you shared in the previous section.',
      screenType: 'standard',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      order: 3,
      title: 'Where Does Your Time Go?',
      subtitle: 'Phone usage, social media habits, and 7-day Screen Time report.',
      description:
        'Be realistic about your daily screen habits so we can understand your real distractions.',
      screenType: 'digital_wellbeing',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
    {
      sectionKey: 'sec_actual_challenges',
      order: 4,
      title: "What's Stopping You?",
      subtitle: 'Identify the real obstacles holding back your progress.',
      description:
        'Your answers help us design genuine support. Nobody is judging you here.',
      screenType: 'standard',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
    {
      sectionKey: 'sec_expected_support',
      order: 5,
      title: 'What Would Help You Move Forward?',
      subtitle: 'Tell us the guidance, facilities, and structure you wish you had.',
      description:
        'We will use these insights to plan practical workshops, mentorship, and career activities.',
      screenType: 'standard',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
    {
      sectionKey: 'sec_voice_recording',
      order: 6,
      title: 'Speak Your Mind',
      subtitle:
        "Sometimes it's easier to explain your thoughts in your own words. Tell us what you're going through, what is confusing you, and what kind of support you actually need.",
      description:
        'Your voice recording is not intended for entertainment or public playback. We want to understand your actual problems, thoughts, and expectations so that we can identify the kind of guidance and support that may genuinely help you.\n\nYour recording will only be accessible to the authorized administrator and will not be shared with other students.',
      screenType: 'voice_recording',
      isEnabled: true,
      conditionalLogic: { enabled: false, combinator: 'AND', rules: [] },
    },
  ];

  const questions = [
    // ================= SCREEN 03: CURRENT POSITION =================
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_learning_activities',
      order: 1,
      groupLabel: 'Current Learning',
      title: 'What are you currently learning?',
      description: 'Select all activities that apply to your current routine.',
      type: 'multiple_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Technical skills (coding, tools, domain skills)', value: 'technical_skills' },
        { label: 'College subjects / semester coursework', value: 'college_subjects' },
        { label: 'Online courses / certifications', value: 'online_courses' },
        { label: 'Competitive examinations / GATE', value: 'competitive_exams' },
        { label: 'Academic or personal projects', value: 'projects' },
        { label: 'Not learning anything extra right now', value: 'not_learning' },
      ]),
      analyticsTag: 'learning_activities',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_focus_college_only',
      order: 2,
      groupLabel: 'Current Learning',
      title: 'Are you focusing only on college subjects?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, only college subjects', value: 'yes' },
        { label: 'No, I also learn other things', value: 'no' },
      ]),
      analyticsTag: 'college_only',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_learning_tech_skills',
      order: 3,
      groupLabel: 'Current Learning',
      title: 'Are you learning any additional technical skills?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, actively learning', value: 'yes_actively' },
        { label: 'Started, but inconsistent', value: 'inconsistent' },
        { label: 'No, not currently', value: 'no' },
      ]),
      analyticsTag: 'technical_learning',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_attending_online_courses',
      order: 4,
      groupLabel: 'Current Learning',
      title: 'Are you attending any online courses?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, attending regularly', value: 'yes_regularly' },
        { label: 'Enrolled, but rarely watch / paused', value: 'paused' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'online_courses',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_preparing_competitive',
      order: 5,
      groupLabel: 'Current Learning',
      title: 'Are you preparing for any competitive examinations?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, GATE', value: 'yes_gate' },
        { label: 'Yes, Government / Other Competitive Exams', value: 'yes_govt_other' },
        { label: 'Both GATE & Other Competitive Exams', value: 'both' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'competitive_prep',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_working_projects',
      order: 6,
      groupLabel: 'Current Learning',
      title: 'Are you working on any projects?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, actively building a project', value: 'yes_building' },
        { label: 'Built one earlier, none right now', value: 'earlier' },
        { label: 'Planning to start soon', value: 'planning' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'working_projects',
    },
    {
      sectionKey: 'sec_current_position',
      questionKey: 'q_career_plans',
      order: 7,
      groupLabel: 'Career Plans',
      title: 'What are your current plans for your future career?',
      description: 'You may choose multiple options, or select Still confused / Not sure.',
      type: 'multiple_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Private-sector job', value: 'private_job' },
        { label: 'Software / IT career', value: 'software_it' },
        { label: 'Government job', value: 'government_job' },
        { label: 'Higher studies', value: 'higher_studies' },
        { label: 'GATE preparation', value: 'gate' },
        { label: 'Competitive examinations', value: 'competitive_exams' },
        { label: 'Entrepreneurship', value: 'entrepreneurship' },
        { label: 'Planning to decide after graduation', value: 'decide_after_graduation' },
        { label: 'Still confused', value: 'still_confused' },
        { label: 'Not sure', value: 'not_sure' },
      ]),
      analyticsTag: 'career_plans',
    },

    // ================= SCREEN 04: PERSONALIZED TIME MANAGEMENT =================
    // GATE Branch
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_gate_daily_hours',
      order: 1,
      groupLabel: 'GATE Preparation Time',
      title: 'How many hours do you spend preparing for GATE daily?',
      type: 'time_duration',
      isRequired: true,
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'gate' },
          { sourceQuestionKey: 'q_preparing_competitive', operator: 'in', value: ['yes_gate', 'both'] },
        ],
      },
      analyticsTag: 'gate_daily_hours',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_gate_days_per_week',
      order: 2,
      groupLabel: 'GATE Preparation Time',
      title: 'How many days per week do you study for GATE?',
      description: 'Enter 0 if you have not started preparing yet.',
      type: 'number',
      placeholder: 'Enter days (0 - 7)',
      isRequired: true,
      validation: { min: 0, max: 7 },
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'gate' },
          { sourceQuestionKey: 'q_preparing_competitive', operator: 'in', value: ['yes_gate', 'both'] },
        ],
      },
      analyticsTag: 'gate_days_per_week',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_gate_study_plan',
      order: 3,
      groupLabel: 'GATE Preparation Time',
      title: 'Are you following a structured GATE study plan?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, following strictly', value: 'yes_strictly' },
        { label: 'Mostly following', value: 'mostly' },
        { label: 'Made a plan, struggling to follow', value: 'struggling' },
        { label: 'No study plan yet', value: 'no_plan' },
        { label: 'No, not preparing right now', value: 'no' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'gate' },
          { sourceQuestionKey: 'q_preparing_competitive', operator: 'in', value: ['yes_gate', 'both'] },
        ],
      },
      analyticsTag: 'gate_study_plan',
    },

    // Technical Learning Branch
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tech_learning_time',
      order: 4,
      groupLabel: 'Technical Skill Time',
      title: 'How much time do you spend learning technical skills daily?',
      type: 'time_duration',
      isRequired: true,
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'technical_skills' },
          { sourceQuestionKey: 'q_learning_tech_skills', operator: 'in', value: ['yes_actively', 'inconsistent'] },
        ],
      },
      analyticsTag: 'tech_learning_time',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tech_practical_time',
      order: 5,
      groupLabel: 'Technical Skill Time',
      title: 'How much time do you spend on practical implementation (hands-on coding/building)?',
      type: 'time_duration',
      isRequired: true,
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'technical_skills' },
          { sourceQuestionKey: 'q_learning_tech_skills', operator: 'in', value: ['yes_actively', 'inconsistent'] },
        ],
      },
      analyticsTag: 'tech_practical_time',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tech_roadmap',
      order: 6,
      groupLabel: 'Technical Skill Time',
      title: 'Do you follow a clear roadmap for your technical learning?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, I follow a clear roadmap', value: 'yes' },
        { label: 'Somewhat, mixing tutorials', value: 'partial' },
        { label: 'No, I learn randomly without a roadmap', value: 'no' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'technical_skills' },
          { sourceQuestionKey: 'q_learning_tech_skills', operator: 'in', value: ['yes_actively', 'inconsistent'] },
        ],
      },
      analyticsTag: 'tech_roadmap',
    },

    // Government / Competitive Exams Branch
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_govt_prep_time',
      order: 7,
      groupLabel: 'Government & Competitive Exam Preparation',
      title: 'How much time do you spend preparing for government or competitive exams daily?',
      type: 'time_duration',
      isRequired: true,
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'government_job' },
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'competitive_exams' },
          { sourceQuestionKey: 'q_preparing_competitive', operator: 'in', value: ['yes_govt_other', 'both'] },
        ],
      },
      analyticsTag: 'govt_prep_time',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_govt_daily_schedule',
      order: 8,
      groupLabel: 'Government & Competitive Exam Preparation',
      title: 'Do you follow a daily schedule for exam preparation?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, consistently', value: 'yes' },
        { label: 'Only occasionally', value: 'sometimes' },
        { label: 'No daily schedule yet', value: 'no' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'government_job' },
          { sourceQuestionKey: 'q_career_plans', operator: 'contains', value: 'competitive_exams' },
          { sourceQuestionKey: 'q_preparing_competitive', operator: 'in', value: ['yes_govt_other', 'both'] },
        ],
      },
      analyticsTag: 'govt_daily_schedule',
    },

    // College Subjects Only Branch
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_college_study_time',
      order: 9,
      groupLabel: 'College Studies Focus',
      title: 'How much time do you spend studying college subjects daily (outside classes)?',
      type: 'time_duration',
      isRequired: true,
      conditionalLogic: {
        enabled: true,
        combinator: 'AND',
        rules: [{ sourceQuestionKey: 'q_focus_college_only', operator: 'equals', value: 'yes' }],
      },
      analyticsTag: 'college_study_time',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_college_plan_extra',
      order: 10,
      groupLabel: 'College Studies Focus',
      title: 'Are you planning to learn additional career/technical skills alongside college subjects?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, planning to start very soon', value: 'yes_soon' },
        { label: 'Want to, but not sure where to begin', value: 'unsure_start' },
        { label: 'Maybe after exams', value: 'after_exams' },
        { label: 'No, focusing only on degree right now', value: 'no' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'AND',
        rules: [{ sourceQuestionKey: 'q_focus_college_only', operator: 'equals', value: 'yes' }],
      },
      analyticsTag: 'college_plan_extra',
    },

    // Not Learning Anything Branch
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_not_learning_plan_start',
      order: 11,
      groupLabel: 'Getting Started',
      title: 'Are you planning to start learning something outside classes?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, very soon', value: 'yes_soon' },
        { label: 'Want to, but keep delaying', value: 'delaying' },
        { label: 'Not sure right now', value: 'not_sure' },
        { label: 'No', value: 'no' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [{ sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'not_learning' }],
      },
      analyticsTag: 'not_learning_plan_start',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_not_learning_know_what',
      order: 12,
      groupLabel: 'Getting Started',
      title: 'Do you know what you want to learn?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, I know clearly', value: 'yes_clearly' },
        { label: 'I have a rough idea', value: 'rough_idea' },
        { label: 'No, I am unsure what to choose', value: 'no_unsure' },
      ]),
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [{ sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'not_learning' }],
      },
      analyticsTag: 'not_learning_know_what',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_not_learning_blocker',
      order: 13,
      groupLabel: 'Getting Started',
      title: 'What is stopping you from starting right now?',
      type: 'long_text',
      placeholder: 'Share honestly — confusion, lack of time, phone distraction, or anything else...',
      isRequired: false,
      conditionalLogic: {
        enabled: true,
        combinator: 'OR',
        rules: [{ sourceQuestionKey: 'q_learning_activities', operator: 'contains', value: 'not_learning' }],
      },
      analyticsTag: 'not_learning_blocker',
    },

    // Common Time-Management Questions (Always Shown)
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tm_daily_routine',
      order: 14,
      groupLabel: 'Daily Habits',
      title: 'Do you follow a daily routine?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, consistently', value: 'yes_consistently' },
        { label: 'Most days, with breaks', value: 'most_days' },
        { label: 'Rarely', value: 'rarely' },
        { label: 'No daily routine at all', value: 'no' },
      ]),
      analyticsTag: 'daily_routine',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tm_complete_tasks',
      order: 15,
      groupLabel: 'Daily Habits',
      title: 'Do you complete planned tasks?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Almost always', value: 'always' },
        { label: 'Usually', value: 'usually' },
        { label: 'Only sometimes', value: 'sometimes' },
        { label: 'Rarely finish planned tasks', value: 'rarely' },
        { label: "No, I don't plan daily tasks", value: 'no' },
      ]),
      analyticsTag: 'complete_tasks',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tm_postpone',
      order: 16,
      groupLabel: 'Daily Habits',
      title: 'Do you postpone important activities?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Very frequently', value: 'very_frequently' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'Rarely', value: 'rarely' },
        { label: 'Never', value: 'never' },
      ]),
      analyticsTag: 'postpone_activities',
    },
    {
      sectionKey: 'sec_time_management',
      questionKey: 'q_tm_realistic_daily',
      order: 17,
      groupLabel: 'Daily Habits',
      title: 'How much time can you realistically dedicate to career development every day?',
      type: 'time_duration',
      isRequired: true,
      analyticsTag: 'realistic_career_time',
    },

    // ================= SCREEN 05: DIGITAL WELLBEING =================
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_phone_daily',
      order: 1,
      groupLabel: 'Screen Usage',
      title: 'How many hours do you spend on your phone daily?',
      type: 'time_duration',
      isRequired: true,
      analyticsTag: 'daily_phone_hours',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_social_daily',
      order: 2,
      groupLabel: 'Screen Usage',
      title: 'How much time do you spend on social media daily?',
      type: 'time_duration',
      isRequired: true,
      analyticsTag: 'social_media_hours',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_most_used_apps',
      order: 3,
      groupLabel: 'Screen Usage',
      title: 'Which applications do you use most?',
      description: 'Select all applications that take up most of your screen time.',
      type: 'multiple_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Instagram', value: 'instagram' },
        { label: 'YouTube', value: 'youtube' },
        { label: 'WhatsApp', value: 'whatsapp' },
        { label: 'Facebook', value: 'facebook' },
        { label: 'Snapchat', value: 'snapchat' },
        { label: 'Gaming', value: 'gaming' },
        { label: 'Other', value: 'other' },
      ]),
      analyticsTag: 'most_used_apps',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_check_studying',
      order: 4,
      groupLabel: 'Focus & Distraction',
      title: 'Do you frequently check your phone while studying?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, very frequently', value: 'yes_frequently' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'Rarely', value: 'rarely' },
        { label: 'Never', value: 'never' },
      ]),
      analyticsTag: 'phone_while_studying',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_affect_productivity',
      order: 5,
      groupLabel: 'Focus & Distraction',
      title: 'Does social media affect your productivity?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, a lot', value: 'yes_a_lot' },
        { label: 'Somewhat', value: 'somewhat' },
        { label: 'Slightly', value: 'slightly' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'social_media_impact',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_tried_reducing',
      order: 6,
      groupLabel: 'Focus & Distraction',
      title: 'Have you tried reducing your screen time?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, and it worked', value: 'yes_worked' },
        { label: 'Yes, tried but went back to old habits', value: 'tried_relapsed' },
        { label: 'Thought about it, not tried yet', value: 'thought_about_it' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'tried_reducing_screen_time',
    },
    {
      sectionKey: 'sec_digital_wellbeing',
      questionKey: 'q_dw_screenshot',
      order: 7,
      groupLabel: 'Mandatory 7-Day Screen Time Report',
      title: 'Upload your Digital Wellbeing / Screen Time report for the last 7 days.',
      description: 'PNG, JPG, or JPEG screenshot showing your weekly app usage dashboard.',
      type: 'image_upload',
      isRequired: true,
      validation: {
        allowedMimeTypes: ['image/png', 'image/jpeg'],
        maxFileSizeMB: 5,
        helpInstructions: [
          'Android: Settings → Digital Wellbeing & Parental Controls → Dashboard.',
          'iPhone: Settings → Screen Time → See All App & Website Activity → Week.',
        ],
        privacyReminder:
          'Privacy reminder: Please crop out or hide personal notifications and any unrelated sensitive information before uploading. Only the authorized administrator can view this screenshot.',
      },
      analyticsTag: 'screen_time_screenshot',
    },

    // ================= SCREEN 06: YOUR ACTUAL CHALLENGES =================
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_biggest_challenges',
      order: 1,
      groupLabel: 'Core Challenges',
      title: 'What is your biggest challenge right now?',
      description: 'Select all challenges that apply to you honestly.',
      type: 'multiple_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Lack of direction', value: 'lack_of_direction' },
        { label: 'Lack of technical knowledge', value: 'lack_of_technical_knowledge' },
        { label: 'Poor time management', value: 'poor_time_management' },
        { label: 'Procrastination', value: 'procrastination' },
        { label: 'Lack of confidence', value: 'lack_of_confidence' },
        { label: 'Social media distractions', value: 'social_media_distractions' },
        { label: 'Lack of guidance', value: 'lack_of_guidance' },
        { label: 'Fear of failure', value: 'fear_of_failure' },
        { label: 'Career confusion', value: 'career_confusion' },
        { label: 'Financial limitations', value: 'financial_limitations' },
        { label: 'Other', value: 'other' },
      ]),
      analyticsTag: 'challenges',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_know_where_start',
      order: 2,
      groupLabel: 'Self-Reflection',
      title: 'Do you know where to start your career preparation?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, clearly', value: 'yes' },
        { label: 'Somewhat, still unsure of steps', value: 'somewhat' },
        { label: 'No, I do not know where to start', value: 'no' },
      ]),
      analyticsTag: 'know_where_start',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_struggle_tm',
      order: 3,
      groupLabel: 'Self-Reflection',
      title: 'Do you struggle with time management?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, frequently', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'struggle_time_management',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_stay_consistent',
      order: 4,
      groupLabel: 'Self-Reflection',
      title: 'Do you find it difficult to stay consistent?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, very difficult', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No, I stay fairly consistent', value: 'no' },
      ]),
      analyticsTag: 'difficulty_consistency',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_lack_confidence',
      order: 5,
      groupLabel: 'Self-Reflection',
      title: 'Do you lack confidence in your skills?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'lack_confidence',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_confused_career',
      order: 6,
      groupLabel: 'Self-Reflection',
      title: 'Are you confused about choosing a career?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes', value: 'yes' },
        { label: 'Somewhat', value: 'somewhat' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'confused_career',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_stop_halfway',
      order: 7,
      groupLabel: 'Self-Reflection',
      title: 'Do you start learning but stop halfway?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, often', value: 'yes_often' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'Rarely / No', value: 'no' },
      ]),
      analyticsTag: 'stop_halfway',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_phone_distraction',
      order: 8,
      groupLabel: 'Self-Reflection',
      title: 'Do you feel distracted by your phone?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, heavily', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'phone_distraction',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_afraid_failure',
      order: 9,
      groupLabel: 'Self-Reflection',
      title: 'Are you afraid of failure?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'afraid_failure',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_falling_behind',
      order: 10,
      groupLabel: 'Self-Reflection',
      title: 'Do you feel you are falling behind your friends?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, often', value: 'yes' },
        { label: 'Sometimes', value: 'sometimes' },
        { label: 'No', value: 'no' },
      ]),
      analyticsTag: 'falling_behind',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_preventing_goals',
      order: 11,
      groupLabel: 'Your Situation',
      title: 'What is preventing you from achieving your goals?',
      type: 'text',
      placeholder: 'Briefly describe the main barrier in your own words...',
      isRequired: false,
      analyticsTag: 'preventing_goals',
    },
    {
      sectionKey: 'sec_actual_challenges',
      questionKey: 'q_ch_honest_problem',
      order: 12,
      groupLabel: 'Open Reflection (Optional)',
      title: 'Tell us honestly about the biggest problem you are facing right now.',
      type: 'long_text',
      placeholder: 'Write freely and honestly. Only the authorized administrator reads this.',
      isRequired: false,
      analyticsTag: 'honest_problem_statement',
    },

    // ================= SCREEN 07: EXPECTED SUPPORT & FACILITIES =================
    {
      sectionKey: 'sec_expected_support',
      questionKey: 'q_sup_facilities',
      order: 1,
      groupLabel: 'Support & Facilities',
      title: 'If you had the right facilities and guidance, what would you like to have?',
      description: 'Select all facilities and guidance areas that would genuinely help you.',
      type: 'multiple_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Personal career roadmap', value: 'personal_career_roadmap' },
        { label: 'Technical skill development', value: 'technical_skill_development' },
        { label: 'Daily learning tasks', value: 'daily_learning_tasks' },
        { label: 'Weekly progress tracking', value: 'weekly_progress_tracking' },
        { label: 'GATE preparation guidance', value: 'gate_preparation_guidance' },
        { label: 'Government exam guidance', value: 'government_exam_guidance' },
        { label: 'Placement preparation', value: 'placement_preparation' },
        { label: 'Internship guidance', value: 'internship_guidance' },
        { label: 'Resume and LinkedIn support', value: 'resume_linkedin_support' },
        { label: 'English communication sessions', value: 'english_communication_sessions' },
        { label: 'Interview preparation', value: 'interview_preparation' },
        { label: 'Project development guidance', value: 'project_development_guidance' },
        { label: 'Personal mentorship', value: 'personal_mentorship' },
        { label: 'Peer learning community', value: 'peer_learning_community' },
        { label: 'Still not sure what I need', value: 'still_not_sure' },
      ]),
      analyticsTag: 'expected_support',
    },
    {
      sectionKey: 'sec_expected_support',
      questionKey: 'q_sup_when_start',
      order: 2,
      groupLabel: 'Commitment & Readiness',
      title: 'When are you planning to start improving yourself?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Immediately (starting now)', value: 'immediately' },
        { label: 'Within this week', value: 'this_week' },
        { label: 'Within this month', value: 'this_month' },
        { label: 'After semester exams', value: 'after_exams' },
        { label: 'Not sure yet', value: 'not_sure' },
      ]),
      analyticsTag: 'start_timeline',
    },
    {
      sectionKey: 'sec_expected_support',
      questionKey: 'q_sup_weekly_hours',
      order: 3,
      groupLabel: 'Commitment & Readiness',
      title: 'How many hours can you dedicate weekly?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Less than 5 hours / week', value: 'lt_5' },
        { label: '5 - 10 hours / week', value: '5_to_10' },
        { label: '10 - 15 hours / week', value: '10_to_15' },
        { label: '15 - 25 hours / week', value: '15_to_25' },
        { label: '25+ hours / week', value: 'gt_25' },
      ]),
      analyticsTag: 'weekly_dedication',
    },
    {
      sectionKey: 'sec_expected_support',
      questionKey: 'q_sup_consistent_ready',
      order: 4,
      groupLabel: 'Commitment & Readiness',
      title: 'Are you ready to work consistently towards your goals?',
      type: 'single_choice',
      isRequired: true,
      options: makeOptions([
        { label: 'Yes, I am ready to stay committed', value: 'yes_committed' },
        { label: 'Yes, if I get guidance and accountability', value: 'yes_with_guidance' },
        { label: 'I want to, though consistency is hard for me', value: 'need_help_consistency' },
        { label: 'Still figuring out my direction first', value: 'figuring_out' },
      ]),
      analyticsTag: 'consistency_readiness',
    },
    {
      sectionKey: 'sec_expected_support',
      questionKey: 'q_sup_final_notes',
      order: 5,
      groupLabel: 'Additional Note (Optional)',
      title: 'Anything else you want us to know about the support you need?',
      type: 'long_text',
      placeholder: 'Optional message for the career guidance team...',
      isRequired: false,
      analyticsTag: 'support_notes',
    },

    // ================= SCREEN 08: PERSONAL VOICE RECORDING =================
    {
      sectionKey: 'sec_voice_recording',
      questionKey: 'q_voice_recording',
      order: 1,
      groupLabel: 'Private Voice Reflection (Optional)',
      title: 'Share your thoughts in your own voice',
      description:
        'You can record a short voice message or skip this step if you prefer not to record.',
      type: 'audio_recording',
      isRequired: false,
      validation: {
        suggestedPrompts: [
          'What is your biggest confusion about your future?',
          'What do you actually want to achieve?',
          "Why haven't you started working towards your goals yet?",
          'What difficulties are you currently facing?',
          'What kind of help would genuinely make a difference?',
          'Is there anything you cannot express through the previous questions?',
        ],
        privacyReminder:
          'Your voice recording will only be accessible to the authorized administrator and will not be shared with other students.',
      },
      analyticsTag: 'voice_recording',
    },
  ];

  return { sections, questions };
}

export async function ensureInitialSeed() {
  // 1. Seed default Admin if no admin exists
  const adminCount = await Admin.countDocuments();
  let defaultAdmin = await Admin.findOne({ email: env.adminSeedEmail });
  if (adminCount === 0) {
    const passwordHash = await Admin.hashPassword(env.adminSeedPassword);
    defaultAdmin = await Admin.create({
      name: env.adminSeedName,
      email: env.adminSeedEmail,
      passwordHash,
      role: 'superadmin',
      isActive: true,
    });
  }

  // 2. Seed SystemSettings singleton
  await SystemSettings.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        telegramInviteUrl: env.telegramInviteUrl,
        maxRecordingDurationSeconds: env.maxRecordingDurationSeconds,
        maxScreenshotSizeMB: env.maxScreenshotSizeMB,
        maxAudioSizeMB: env.maxAudioSizeMB,
        maxFileSizeMB: env.maxFileSizeMB,
        allowAdminAudioDownload: true,
        surveyAcceptingResponses: true,
      },
    },
    { upsert: true, new: true }
  );

  // 3. Seed canonical SurveyVersion 1 if none exists
  const versionCount = await SurveyVersion.countDocuments();
  if (versionCount === 0) {
    const version = await SurveyVersion.create({
      versionNumber: 1,
      title: 'Third-Year Student Self-Discovery & Career Assessment',
      description:
        'Canonical dynamic survey covering current position, personalized time management, digital wellbeing, challenges, expected support, and optional voice reflection.',
      status: 'published',
      publishedAt: new Date(),
      createdBy: defaultAdmin?._id || null,
    });

    const { sections, questions } = buildCanonicalSurveyTemplate();
    const insertedSections = await SurveySection.insertMany(
      sections.map((sec) => ({
        ...sec,
        surveyVersionId: version._id,
      }))
    );

    const sectionMap = new Map(insertedSections.map((s) => [s.sectionKey, s]));

    await SurveyQuestion.insertMany(
      questions.map((q) => {
        const sec = sectionMap.get(q.sectionKey);
        return {
          ...q,
          surveyVersionId: version._id,
          sectionId: sec._id,
        };
      })
    );
  } else {
    // Ensure canonical Time Management questions include explicit "No" options on already-seeded v1
    const v1 = await SurveyVersion.findOne({ versionNumber: 1 });
    if (v1) {
      const { questions } = buildCanonicalSurveyTemplate();
      const targetKeys = ['q_gate_days_per_week', 'q_gate_study_plan', 'q_tm_complete_tasks'];
      for (const qKey of targetKeys) {
        const tpl = questions.find((q) => q.questionKey === qKey);
        if (tpl) {
          await SurveyQuestion.updateOne(
            { surveyVersionId: v1._id, questionKey: qKey },
            { $set: { options: tpl.options || [], description: tpl.description || '' } }
          );
        }
      }
    }
  }
}
