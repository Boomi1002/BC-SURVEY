/**
 * Shared Conditional Logic Evaluator
 * Evaluates question and section visibility rules against a map of { [questionKey]: answerValue }.
 * Keep logic deterministic and identical to client/src/utils/conditionalLogic.js.
 */

export function isEmptyValue(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') return val.trim() === '';
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === 'object') {
    if ('hours' in val || 'minutes' in val) {
      if (val.touched === true || val.none === true) return false;
      return (Number(val.hours) || 0) === 0 && (Number(val.minutes) || 0) === 0;
    }
    if ('fileId' in val) return !val.fileId;
    if ('voiceRecordingId' in val) return !val.voiceRecordingId;
    return Object.keys(val).length === 0;
  }
  return false;
}

function normalizeComparable(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && !Array.isArray(val)) {
    if ('hours' in val || 'minutes' in val) {
      return (Number(val.hours) || 0) * 60 + (Number(val.minutes) || 0);
    }
  }
  return val;
}

export function evaluateRule(rule, answersMap) {
  if (!rule || !rule.sourceQuestionKey) return true;
  const rawAnswer = answersMap?.[rule.sourceQuestionKey];
  const target = rule.value;

  switch (rule.operator) {
    case 'is_empty':
      return isEmptyValue(rawAnswer);
    case 'is_not_empty':
      return !isEmptyValue(rawAnswer);
    case 'equals': {
      if (Array.isArray(rawAnswer)) {
        return rawAnswer.length === 1 && String(rawAnswer[0]) === String(target);
      }
      return !isEmptyValue(rawAnswer) && String(rawAnswer) === String(target);
    }
    case 'not_equals': {
      if (Array.isArray(rawAnswer)) {
        return !rawAnswer.map(String).includes(String(target));
      }
      return String(rawAnswer ?? '') !== String(target);
    }
    case 'contains': {
      if (Array.isArray(rawAnswer)) {
        return rawAnswer.map(String).includes(String(target));
      }
      if (typeof rawAnswer === 'string') {
        return rawAnswer.toLowerCase().includes(String(target ?? '').toLowerCase());
      }
      return false;
    }
    case 'not_contains': {
      if (Array.isArray(rawAnswer)) {
        return !rawAnswer.map(String).includes(String(target));
      }
      if (typeof rawAnswer === 'string') {
        return !rawAnswer.toLowerCase().includes(String(target ?? '').toLowerCase());
      }
      return true;
    }
    case 'in': {
      const targetList = Array.isArray(target)
        ? target.map(String)
        : String(target ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      if (Array.isArray(rawAnswer)) {
        return rawAnswer.some((item) => targetList.includes(String(item)));
      }
      return !isEmptyValue(rawAnswer) && targetList.includes(String(rawAnswer));
    }
    case 'gt': {
      const numAns = Number(normalizeComparable(rawAnswer));
      const numTarget = Number(target);
      if (Number.isNaN(numAns) || Number.isNaN(numTarget)) return false;
      return numAns > numTarget;
    }
    case 'lt': {
      const numAns = Number(normalizeComparable(rawAnswer));
      const numTarget = Number(target);
      if (Number.isNaN(numAns) || Number.isNaN(numTarget)) return false;
      return numAns < numTarget;
    }
    default:
      return true;
  }
}

export function evaluateConditionalLogic(conditionalLogic, answersMap) {
  if (!conditionalLogic || !conditionalLogic.enabled) return true;
  const rules = Array.isArray(conditionalLogic.rules) ? conditionalLogic.rules : [];
  if (rules.length === 0) return true;

  if (conditionalLogic.combinator === 'OR') {
    return rules.some((rule) => evaluateRule(rule, answersMap));
  }
  return rules.every((rule) => evaluateRule(rule, answersMap));
}

export function getApplicableSectionsAndQuestions(sections, questions, answersMap) {
  const visibleSections = (sections || [])
    .filter((s) => s.isEnabled !== false && evaluateConditionalLogic(s.conditionalLogic, answersMap))
    .sort((a, b) => a.order - b.order);

  const visibleSectionKeys = new Set(visibleSections.map((s) => s.sectionKey));

  const visibleQuestions = (questions || [])
    .filter(
      (q) =>
        q.isEnabled !== false &&
        visibleSectionKeys.has(q.sectionKey) &&
        evaluateConditionalLogic(q.conditionalLogic, answersMap)
    )
    .sort((a, b) => a.order - b.order);

  return { visibleSections, visibleQuestions };
}
