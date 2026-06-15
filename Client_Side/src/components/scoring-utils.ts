/**
 * Scoring Calculator Utility
 * Standalone module for calculating questionnaire scores and determining eligibility
 * Can be used independently from the React component
 */

import type { FormData, Question, EligibilityResult, ScoreBreakdown } from './types';

/**
 * Calculate total score from form data
 * @param formData - User's answers mapped by question ID
 * @param questions - Array of all questions with scoring information
 * @returns Total score
 */
export const calculateScore = (formData: FormData, questions: Question[]): number => {
  let totalScore = 0;

  questions.forEach((question) => {
    const answer = formData[question.id];
    
    // Handle multiselect / multi-option checkbox questions
    if (
      (question.type === 'multiselect' ||
        (question.type === 'checkbox' && (question.options?.length ?? 0) > 0)) &&
      Array.isArray(answer)
    ) {
      answer.forEach((value) => {
        const option = question.options?.find((opt) => opt.value === value);
        if (option) {
          totalScore += option.score;
        }
      });
    } 
    // Handle single select/radio questions
    else if (typeof answer === 'string' && question.options) {
      const option = question.options.find((opt) => opt.value === answer);
      if (option) {
        totalScore += option.score;
      }
    }
  });

  return totalScore;
};

/**
 * Calculate detailed score breakdown by category
 * @param formData - User's answers
 * @param questions - Array of questions
 * @returns Breakdown of scores by category
 */
export const calculateScoreBreakdown = (
  formData: FormData,
  questions: Question[]
): ScoreBreakdown => {
  const breakdown: ScoreBreakdown = {
    education: 0,
    profession: 0,
    otcKnowledge: 0,
    instruments: 0,
    tradingType: 0,
    experience: 0,
    knowledge: 0,
    total: 0
  };

  // Education (Q7)
  const educationQ = questions.find(q => q.id === 'q7_education');
  if (educationQ) {
    const answer = formData[educationQ.id];
    const option = educationQ.options?.find(opt => opt.value === answer);
    if (option) breakdown.education = option.score;
  }

  // Profession (Q13)
  const professionQ = questions.find(q => q.id === 'q13_profession');
  if (professionQ) {
    const answer = formData[professionQ.id];
    const option = professionQ.options?.find(opt => opt.value === answer);
    if (option) breakdown.profession = option.score;
  }

  // OTC Knowledge (Q21)
  const otcQ = questions.find(q => q.id === 'q21_otc_knowledge');
  if (otcQ) {
    const answer = formData[otcQ.id];
    const option = otcQ.options?.find(opt => opt.value === answer);
    if (option) breakdown.otcKnowledge = option.score;
  }

  // Instruments (Q22) - multiselect
  const instrumentsQ = questions.find(q => q.id === 'q22_instruments');
  if (instrumentsQ && Array.isArray(formData[instrumentsQ.id])) {
    (formData[instrumentsQ.id] as string[]).forEach(value => {
      const option = instrumentsQ.options?.find(opt => opt.value === value);
      if (option) breakdown.instruments += option.score;
    });
  }

  // Trading Type (Q23)
  const tradingTypeQ = questions.find(q => q.id === 'q23_trading_type');
  if (tradingTypeQ) {
    const answer = formData[tradingTypeQ.id];
    const option = tradingTypeQ.options?.find(opt => opt.value === answer);
    if (option) breakdown.tradingType = option.score;
  }

  // Experience (Q24, Q25, Q26)
  const experienceQuestions = questions.filter(q => 
    q.id === 'q24_years_experience' || 
    q.id === 'q25_num_trades' || 
    q.id === 'q26_lots_traded'
  );
  experienceQuestions.forEach(q => {
    const answer = formData[q.id];
    const option = q.options?.find(opt => opt.value === answer);
    if (option) breakdown.experience += option.score;
  });

  // Knowledge (Q28-Q34)
  const knowledgeQuestions = questions.filter(q => q.category === 'Knowledge');
  knowledgeQuestions.forEach(q => {
    const answer = formData[q.id];
    const option = q.options?.find(opt => opt.value === answer);
    if (option) breakdown.knowledge += option.score;
  });

  breakdown.total = calculateScore(formData, questions);

  return breakdown;
};

/**
 * Determine eligibility based on score
 * @param score - Total calculated score
 * @returns Eligibility result with status, message, and optional leverage limit
 */
export const determineEligibility = (score: number): EligibilityResult => {
  if (score <= 25) {
    return {
      totalScore: score,
      status: 'DECLINED',
      message: 'Based on the information you have provided to us; we do not consider that trading in Forex and CFDs is appropriate for you. We recommend undergoing some education on leveraged Forex and CFD trading and opening a demo account in order to get a better understanding of our products. You may revisit our onboarding procedure in minimum 15 days.'
    };
  } else if (score >= 26 && score <= 70) {
    return {
      totalScore: score,
      status: 'LIMITED',
      leverage: '1:10',
      message: 'Based on the information you have provided to us; we do not consider that trading in Forex and CFDs is appropriate for you. Should you wish to continue to open a trading account your leverage will be limited to 1:10. Upon you acquire experience, you may request upgrade. We recommend undergoing some education on leveraged Forex and CFD trading and opening a demo account in order to get a better understanding of our products.'
    };
  } else {
    return {
      totalScore: score,
      status: 'APPROVED',
      message: 'You have successfully completed the appropriateness level. A live account is now available for funding. Please note that even knowledgeable and well experienced investors can experience losses as a result of trading in Forex and CFDs being complicated products.'
    };
  }
};

/**
 * Validate that all required questions are answered
 * @param formData - User's answers
 * @param questions - Array of questions
 * @returns Array of missing required question numbers
 */
export const validateRequiredFields = (
  formData: FormData,
  questions: Question[]
): number[] => {
  return questions
    .filter((q) => {
      if (!q.required) return false;
      const value = formData[q.id];
      if (
        q.type === 'multiselect' ||
        (q.type === 'checkbox' && (q.options?.length ?? 0) > 0)
      ) {
        return !Array.isArray(value) || value.length === 0;
      }
      return !value;
    })
    .map((q) => q.questionNumber);
};

/**
 * Calculate percentage score
 * @param score - Raw score
 * @param maxScore - Maximum possible score (default 100)
 * @returns Percentage
 */
export const calculatePercentage = (score: number, maxScore: number = 100): number => {
  return Math.round((score / maxScore) * 100);
};

/**
 * Get eligibility color for UI display
 * @param status - Eligibility status
 * @returns Object with background and text color classes
 */
export const getEligibilityColors = (status: 'APPROVED' | 'LIMITED' | 'DECLINED' | 'PENDING' | 'COMPLETED') => {
  switch (status) {
    case 'APPROVED':
    case 'COMPLETED':
      return {
        bg: 'bg-green-50',
        border: 'border-green-500',
        text: 'text-green-700'
      };
    case 'LIMITED':
      return {
        bg: 'bg-yellow-50',
        border: 'border-yellow-500',
        text: 'text-yellow-700'
      };
    case 'DECLINED':
      return {
        bg: 'bg-red-50',
        border: 'border-red-500',
        text: 'text-red-700'
      };
    case 'PENDING':
      return {
        bg: 'bg-blue-50',
        border: 'border-blue-500',
        text: 'text-blue-700'
      };
    default:
      return {
        bg: 'bg-green-50',
        border: 'border-green-500',
        text: 'text-green-700'
      };
  }
};

/**
 * Format score for display
 * @param score - Raw score
 * @returns Formatted string
 */
export const formatScore = (score: number): string => {
  return `${score} / 100`;
};

/**
 * Get progress percentage based on completed questions
 * @param formData - Current form data
 * @param totalQuestions - Total number of questions
 * @returns Percentage of completion
 */
export const getProgressPercentage = (
  formData: FormData,
  totalQuestions: number
): number => {
  const answeredQuestions = Object.keys(formData).length;
  return Math.round((answeredQuestions / totalQuestions) * 100);
};

/**
 * Export form data as JSON
 * @param formData - Form data
 * @param eligibility - Eligibility result
 * @returns JSON string
 */
export const exportAsJSON = (
  formData: FormData,
  eligibility: EligibilityResult
): string => {
  const exportData = {
    timestamp: new Date().toISOString(),
    formData,
    eligibility,
    version: '1.0.0'
  };
  return JSON.stringify(exportData, null, 2);
};

/**
 * Calculate maximum possible score from questions
 * @param questions - Array of questions
 * @returns Maximum possible score
 */
export const getMaximumScore = (questions: Question[]): number => {
  let maxScore = 0;
  
  questions.forEach(question => {
    if (!question.options) return;
    
    if (
      question.type === 'multiselect' ||
      (question.type === 'checkbox' && (question.options?.length ?? 0) > 0)
    ) {
      maxScore += question.options.reduce((sum, opt) => sum + opt.score, 0);
    } else {
      // For single select, take the highest score option
      const maxOptionScore = Math.max(...question.options.map(opt => opt.score));
      maxScore += maxOptionScore;
    }
  });
  
  return maxScore;
};

/**
 * Get recommended actions based on score
 * @param eligibility - Eligibility result
 * @returns Array of recommended actions
 */
export const getRecommendedActions = (eligibility: EligibilityResult): string[] => {
  switch (eligibility.status) {
    case 'APPROVED':
      return [
        'Proceed to account funding',
        'Review our trading platform features',
        'Set up risk management tools',
        'Start with a demo account to familiarize yourself'
      ];
    case 'LIMITED':
      return [
        'Complete financial education courses',
        'Practice with demo account',
        'Start with smaller positions',
        'Review our educational resources',
        'Gain more trading experience before requesting leverage upgrade'
      ];
    case 'DECLINED':
      return [
        'Take comprehensive courses on Forex and CFD trading',
        'Practice with demo accounts for at least 3 months',
        'Study risk management principles',
        'Understand leverage and margin requirements',
        'Reapply after gaining knowledge and experience (minimum 15 days)'
      ];
  }
};

/**
 * Calculate score improvement suggestions
 * @param breakdown - Current score breakdown
 * @returns Suggestions for improvement
 */
export const getImprovementSuggestions = (breakdown: ScoreBreakdown): string[] => {
  const suggestions: string[] = [];
  
  if (breakdown.education < 2) {
    suggestions.push('Consider pursuing higher education in finance or related fields');
  }
  
  if (breakdown.otcKnowledge < 3) {
    suggestions.push('Gain experience in financial institutions or pursue relevant qualifications');
  }
  
  if (breakdown.instruments < 6) {
    suggestions.push('Familiarize yourself with more trading instruments through demo accounts');
  }
  
  if (breakdown.experience < 10) {
    suggestions.push('Increase your trading experience and volume');
  }
  
  if (breakdown.knowledge < 40) {
    suggestions.push('Study trading concepts, volatility, margin requirements, and risk management');
  }
  
  return suggestions;
};

// Export all utilities
export default {
  calculateScore,
  calculateScoreBreakdown,
  determineEligibility,
  validateRequiredFields,
  calculatePercentage,
  getEligibilityColors,
  formatScore,
  getProgressPercentage,
  exportAsJSON,
  getMaximumScore,
  getRecommendedActions,
  getImprovementSuggestions
};