import React, { useState, useEffect } from 'react';
import { api, endpoints } from '../api';

interface Question {
  id: string;
  type: string;
  question: string;
  placeholder?: string;
  options?: string[];
  required: boolean;
  order: number;
}

interface Questionnaire {
  id: string;
  name: string;
  description?: string;
  header?: string;
  footer?: string;
  questions: Question[];
}

interface QuestionnaireModalProps {
  questionnaire: Questionnaire;
  onComplete: () => void;
  onClose: () => void;
}

const QuestionnaireModal: React.FC<QuestionnaireModalProps> = ({
  questionnaire,
  onComplete,
  onClose
}) => {
  const [answers, setAnswers] = useState<{ [questionId: string]: string }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  
  // Group questions into pages (5 questions per page)
  const questionsPerPage = 5;
  const totalPages = Math.ceil(questionnaire.questions.length / questionsPerPage);
  const currentQuestions = questionnaire.questions.slice(
    currentPage * questionsPerPage,
    (currentPage + 1) * questionsPerPage
  );

  const handleInputChange = (questionId: string, value: string) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: value
    }));
  };

  const validateCurrentPage = () => {
    const requiredQuestions = currentQuestions.filter(q => q.required);
    for (const question of requiredQuestions) {
      if (!answers[question.id] || answers[question.id].trim() === '') {
        return false;
      }
    }
    return true;
  };

  const validateAllAnswers = () => {
    const requiredQuestions = questionnaire.questions.filter(q => q.required);
    for (const question of requiredQuestions) {
      if (!answers[question.id] || answers[question.id].trim() === '') {
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentPage()) {
      setError('Please fill in all required fields on this page.');
      return;
    }
    setError('');
    setCurrentPage(prev => Math.min(prev + 1, totalPages - 1));
  };

  const handlePrevious = () => {
    setCurrentPage(prev => Math.max(prev - 1, 0));
    setError('');
  };

  const handleSubmit = async () => {
    if (!validateAllAnswers()) {
      setError('Please fill in all required fields.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const formattedAnswers = Object.entries(answers).map(([questionId, answer]) => ({
        question_id: parseInt(questionId),
        answer: answer
      }));

      const response = await api.post(endpoints.portal.auth.questionnaireSubmit(questionnaire.id), {
        answers: formattedAnswers
      });

      if (response.success) {
        onComplete();
      } else {
        setError(response.error || 'Failed to submit questionnaire');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderQuestion = (question: Question) => {
    const value = answers[question.id] || '';

    switch (question.type) {
      case 'text':
        return (
          <input
            type="text"
            className="form-control"
            placeholder={question.placeholder}
            value={value}
            onChange={(e) => handleInputChange(question.id, e.target.value)}
            required={question.required}
          />
        );

      case 'textarea':
        return (
          <textarea
            className="form-control"
            rows={4}
            placeholder={question.placeholder}
            value={value}
            onChange={(e) => handleInputChange(question.id, e.target.value)}
            required={question.required}
          />
        );

      case 'select':
        return (
          <select
            className="form-select"
            value={value}
            onChange={(e) => handleInputChange(question.id, e.target.value)}
            required={question.required}
          >
            <option value="">Select an option...</option>
            {question.options?.map((option, index) => (
              <option key={index} value={option}>
                {option}
              </option>
            ))}
          </select>
        );

      case 'radio':
        return (
          <div>
            {question.options?.map((option, index) => (
              <div key={index} className="form-check">
                <input
                  className="form-check-input"
                  type="radio"
                  name={`question_${question.id}`}
                  id={`${question.id}_${index}`}
                  value={option}
                  checked={value === option}
                  onChange={(e) => handleInputChange(question.id, e.target.value)}
                  required={question.required}
                />
                <label className="form-check-label" htmlFor={`${question.id}_${index}`}>
                  {option}
                </label>
              </div>
            ))}
          </div>
        );

      case 'checkbox':
        const selectedValues = value ? value.split(',') : [];
        return (
          <div>
            {question.options?.map((option, index) => (
              <div key={index} className="form-check">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id={`${question.id}_${index}`}
                  checked={selectedValues.includes(option)}
                  onChange={(e) => {
                    const currentValues = selectedValues.filter(v => v !== option);
                    if (e.target.checked) {
                      currentValues.push(option);
                    }
                    handleInputChange(question.id, currentValues.join(','));
                  }}
                />
                <label className="form-check-label" htmlFor={`${question.id}_${index}`}>
                  {option}
                </label>
              </div>
            ))}
          </div>
        );

      case 'date':
        return (
          <input
            type="date"
            className="form-control"
            value={value}
            onChange={(e) => handleInputChange(question.id, e.target.value)}
            required={question.required}
          />
        );

      default:
        return (
          <input
            type="text"
            className="form-control"
            placeholder={question.placeholder}
            value={value}
            onChange={(e) => handleInputChange(question.id, e.target.value)}
            required={question.required}
          />
        );
    }
  };

  return (
    <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
      <div className="modal-dialog modal-lg modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">
              <i className="fas fa-clipboard-list me-2"></i>
              {questionnaire.name}
            </h5>
              <i className="fas fa-times text-xl cursor-pointer opacity-100 hover:opacity-50 transition-opacity hover:text-gray-600" onClick={onClose}></i>
          </div>

          <div className="modal-body">
            {questionnaire.header && (
              <div className="alert alert-info mb-4">
                <div dangerouslySetInnerHTML={{ __html: questionnaire.header }} />
              </div>
            )}

            {questionnaire.description && (
              <p className="text-muted mb-4">{questionnaire.description}</p>
            )}

            {error && (
              <div className="alert alert-danger">
                <i className="fas fa-exclamation-triangle me-2"></i>
                {error}
              </div>
            )}

            {/* Progress bar */}
            {totalPages > 1 && (
              <div className="mb-4">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <small className="text-muted">
                    Page {currentPage + 1} of {totalPages}
                  </small>
                  <small className="text-muted">
                    {Math.round(((currentPage + 1) / totalPages) * 100)}% Complete
                  </small>
                </div>
                <div className="progress">
                  <div
                    className="progress-bar"
                    role="progressbar"
                    style={{ width: `${((currentPage + 1) / totalPages) * 100}%` }}
                  ></div>
                </div>
              </div>
            )}

            {/* Questions */}
            <div className="questions-container">
              {currentQuestions.map((question, index) => (
                <div key={question.id} className="mb-4">
                  <label className="form-label fw-bold">
                    {question.question}
                    {question.required && <span className="text-danger ms-1">*</span>}
                  </label>
                  {renderQuestion(question)}
                </div>
              ))}
            </div>

            {questionnaire.footer && currentPage === totalPages - 1 && (
              <div className="alert alert-secondary mt-4">
                <div dangerouslySetInnerHTML={{ __html: questionnaire.footer }} />
              </div>
            )}
          </div>

          <div className="modal-footer">
            <div className="d-flex justify-content-between w-100">
              <div>
                {currentPage > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={handlePrevious}
                    disabled={loading}
                  >
                    <i className="fas fa-chevron-left me-2"></i>
                    Previous
                  </button>
                )}
              </div>

              <div>
                {currentPage < totalPages - 1 ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleNext}
                    disabled={loading}
                  >
                    Next
                    <i className="fas fa-chevron-right ms-2"></i>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={handleSubmit}
                    disabled={loading || !validateAllAnswers()}
                  >
                    {loading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                        Submitting...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-check me-2"></i>
                        Submit Questionnaire
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuestionnaireModal;
