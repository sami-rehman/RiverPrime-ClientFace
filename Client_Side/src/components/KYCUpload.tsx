import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import useSettings from '../hooks/useSettings';
import { api, endpoints } from '../api';

// Interfaces
interface Document {
    id: string;
    label: string;
    selectedFile: File | null;
    uploadedFile: File | null;
    expiryDate: string;
}

interface DocumentSection {
    value: string;
    label: string;
    description: string;
    icon: string;
    color: string;
    examples: string[];
    documents: Document[];
}

const KYCUpload: React.FC = () => {
    const { settings } = useSettings();
    const [documentSections, setDocumentSections] = useState<DocumentSection[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<{[key: string]: boolean}>({});
    const [clientId, setClientId] = useState<string>('');
    const [error, setError] = useState('');
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [uploadedCount, setUploadedCount] = useState(0);
    const [countdown, setCountdown] = useState(5);
    const fileInputRefs = useRef<{[key: string]: HTMLInputElement | null}>({});
    const location = useLocation();

    const clientPortalUrl = settings?.general?.clientPortalUrl || `${window.location.protocol}//${window.location.hostname}:8081`;

    // Extract client ID from URL parameters or localStorage (for backwards compatibility)
    useEffect(() => {
        const searchParams = new URLSearchParams(location.search);
        const urlClientId = searchParams.get('client_id');
        const storedClientId = localStorage.getItem('clientId');
        
        if (urlClientId) {
            setClientId(urlClientId);
        } else if (storedClientId) {
            setClientId(storedClientId);
        } else {
            setError('Client ID not found. Please use the correct link or log in again.');
        }
    }, [location]);

    // Countdown effect for success modal
    useEffect(() => {
        if (showSuccessModal && countdown > 0) {
            const timer = setTimeout(() => {
                setCountdown(countdown - 1);
            }, 1000);
            return () => clearTimeout(timer);
        } else if (showSuccessModal && countdown === 0) {
            window.location.href = `${clientPortalUrl}/login`;
        }
    }, [showSuccessModal, countdown, clientPortalUrl]);

    // Initialize document sections
    useEffect(() => {
        setDocumentSections([
            {
                value: 'Proof of Residence',
                label: 'Proof of Residence',
                description: 'Document showing your current address',
                icon: 'fas fa-home',
                color: 'info',
                examples: ['Utility Bill', 'Bank Statement', 'Rental Agreement'],
                documents: []
            },
            {
                value: 'Deposit Verification',
                label: 'Deposit Verification',
                description: 'Document verifying source of funds',
                icon: 'fas fa-university',
                color: 'success',
                examples: ['Bank Statement', 'Salary Slip', 'Investment Statement'],
                documents: []
            }
        ]);
    }, []);

    // Generate unique ID
    const generateId = () => `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Add document to specific section
    const addDocumentToSection = (sectionValue: string) => {
        const newDocument: Document = {
            id: generateId(),
            label: '',
            selectedFile: null,
            uploadedFile: null,
            expiryDate: ''
        };

        setDocumentSections(prev => 
            prev.map(section => 
                section.value === sectionValue 
                    ? { ...section, documents: [...section.documents, newDocument] }
                    : section
            )
        );
    };

    // Remove document from section
    const removeDocumentFromSection = (sectionValue: string, documentId: string) => {
        setDocumentSections(prev => 
            prev.map(section => 
                section.value === sectionValue 
                    ? { ...section, documents: section.documents.filter(doc => doc.id !== documentId) }
                    : section
            )
        );
    };

    // Update document in section
    const updateDocumentInSection = (sectionValue: string, documentId: string, field: keyof Document, value: any) => {
        setDocumentSections(prev => 
            prev.map(section => 
                section.value === sectionValue 
                    ? {
                        ...section,
                        documents: section.documents.map(doc => 
                            doc.id === documentId ? { ...doc, [field]: value } : doc
                        )
                    }
                    : section
            )
        );
    };

    // Handle file upload
    const handleFileUpload = (sectionValue: string, documentId: string, event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        // Validate file
        const maxSize = 10 * 1024 * 1024; // 10MB
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'];

        if (file.size > maxSize) {
            alert('File size must be less than 10MB');
            return;
        }

        if (!allowedTypes.includes(file.type)) {
            alert('Please upload JPEG, PNG, GIF, or PDF files only');
            return;
        }

        updateDocumentInSection(sectionValue, documentId, 'selectedFile', file);
        updateDocumentInSection(sectionValue, documentId, 'uploadedFile', file);
    };

    // Clear file
    const clearFile = (sectionValue: string, documentId: string) => {
        updateDocumentInSection(sectionValue, documentId, 'selectedFile', null);
        updateDocumentInSection(sectionValue, documentId, 'uploadedFile', null);
    };

    // Calculate progress for section
    const getSectionProgress = (section: DocumentSection) => {
        if (section.documents.length === 0) return 0;
        const completed = section.documents.filter(doc => doc.uploadedFile && doc.label).length;
        return (completed / section.documents.length) * 100;
    };

    // Calculate total progress
    const totalDocuments = documentSections.reduce((sum, section) => 
        sum + section.documents.filter(doc => doc.uploadedFile && doc.label).length, 0
    );

    const totalProgress = documentSections.length > 0 
        ? documentSections.reduce((sum, section) => sum + getSectionProgress(section), 0) / documentSections.length 
        : 0;

    // Map Bootstrap colors to Tailwind colors
    const getColorClasses = (color: string) => {
        switch (color) {
            case 'primary':
                return {
                    bg: 'bg-blue-600',
                    bgLight: 'bg-blue-50',
                    text: 'text-blue-600',
                    border: 'border-blue-600',
                    hover: 'hover:bg-blue-700',
                    outline: 'border-blue-600 text-blue-600 hover:bg-blue-50'
                };
            case 'info':
                return {
                    bg: 'bg-cyan-600',
                    bgLight: 'bg-cyan-50',
                    text: 'text-cyan-600',
                    border: 'border-cyan-600',
                    hover: 'hover:bg-cyan-700',
                    outline: 'border-cyan-600 text-cyan-600 hover:bg-cyan-50'
                };
            case 'success':
                return {
                    bg: 'bg-green-600',
                    bgLight: 'bg-green-50',
                    text: 'text-green-600',
                    border: 'border-green-600',
                    hover: 'hover:bg-green-700',
                    outline: 'border-green-600 text-green-600 hover:bg-green-50'
                };
            default:
                return {
                    bg: 'bg-gray-600',
                    bgLight: 'bg-gray-50',
                    text: 'text-gray-600',
                    border: 'border-gray-600',
                    hover: 'hover:bg-gray-700',
                    outline: 'border-gray-600 text-gray-600 hover:bg-gray-50'
                };
        }
    };

    // Handle submit
    const handleSubmit = async () => {
        if (totalDocuments === 0) {
            alert('Please add at least one document');
            return;
        }

        if (!clientId) {
            setError('Client ID not found. Please use the correct link or log in again.');
            return;
        }

        setIsSubmitting(true);

        try {
            let uploadedCountLocal = 0;
            let totalToUpload = 0;

            // Count total documents to upload
            documentSections.forEach(section => {
                section.documents.forEach(doc => {
                    if (doc.uploadedFile && doc.label) {
                        totalToUpload++;
                    }
                });
            });

            // Upload each document individually
            for (const section of documentSections) {
                for (const doc of section.documents) {
                    if (doc.uploadedFile && doc.label) {
                        const formData = new FormData();
                        formData.append('file', doc.uploadedFile);
                        formData.append('section', section.value);
                        formData.append('label', doc.label);
                        formData.append('expiry_date', doc.expiryDate || '');
                        formData.append('uploaded_by', 'client');
                        formData.append('captured_by_client', 'true');

                        const response = await api.post(endpoints.clients.byId.kycDocuments(clientId), {
                            formData,
                        });

                        if (!response.success) {
                            const errorData = await response.json();
                            throw new Error(`Failed to upload ${doc.label}: ${errorData.error || errorData.message || 'Unknown error'}`);
                        }

                        uploadedCountLocal++;
                    }
                }
            }

            // Show success message with thank you
            setIsSubmitting(false);
            setUploadedCount(uploadedCountLocal);
            setShowSuccessModal(true);
            setCountdown(5);

            // Reset form
            setDocumentSections(prev => 
                prev.map(section => ({ ...section, documents: [] }))
            );

        } catch (error) {
            console.error('Upload error:', error);
            alert(`Upload failed: ${error.message || 'Unknown error'}`);
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen" style={{background: 'linear-gradient(120deg, #f8fafc 60%, #e9ecef 100%)'}}>
            <div className="container mx-auto px-3 py-4">
                <div className="max-w-6xl mx-auto">
                    <div className="bg-white border-0 shadow-xl rounded-xl">
                        <div className="p-4">
                            {/* Error Display */}
                            {error && (
                                <div className="bg-red-100 border border-red-400 text-red-700 px-3 py-2 rounded-lg mb-3 flex items-center text-sm">
                                    <i className="fas fa-exclamation-triangle mr-2"></i>
                                    {error}
                                </div>
                            )}
                            
                            {/* Header */}
                            <div className="text-center mb-2">
                                <div className="bg-blue-50 rounded-full inline-flex items-center justify-center mb-2 h-12 w-12">
                                 <i className="fa-solid fa-upload text-blue-600 text-2xl"></i>
                                    
                                </div>
                                <h2 className="font-bold text-gray-900 mb-1 text-xl">KYC Document Upload</h2>
                                <p className="text-gray-500 text-sm mb-2">
                                    Please upload your documents for verification. All information is securely encrypted.
                                </p>
                                {clientId && (
                                    <small className="text-gray-500 block mb-2 text-xs">Client ID: {clientId}</small>
                                )}
                                <div className="w-full bg-gray-200 rounded-full h-1.5 mb-2 max-w-md mx-auto">
                                    <div 
                                        className="bg-green-600 h-1.5 rounded-full transition-all duration-300" 
                                        style={{width: `${totalProgress}%`}}
                                    ></div>
                                </div>
                                <small className="text-gray-500 text-xs">Overall Progress: {Math.round(totalProgress)}%</small>
                            </div>

                            {/* Document Sections */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                                {documentSections.map(section => {
                                    const colors = getColorClasses(section.color);
                                    return (
                                        <div key={section.value} className="w-full">
                                            <div className={`bg-white border shadow-md h-full rounded-lg border-l-4 ${colors.border}`}>
                                                <div className="p-3">
                                                    {/* Section Header */}
                                                    <div className="text-center mb-1">
                                                        <div className={`${colors.bgLight} rounded-full inline-flex items-center justify-center mb-2`}>
                                                            <i className={`${section.icon} ${colors.text} text-sm`}></i>
                                                        </div>
                                                        <h5 className="font-bold mb-1 text-sm">{section.label}</h5>
                                                        <p className="text-gray-500 text-xs mb-2">{section.description}</p>
                                                        
                                                        {/* Progress Bar */}
                                                        <div className="w-full bg-gray-200 rounded-full h-1 mb-1">
                                                            <div 
                                                                className={`${colors.bg} h-1 rounded-full transition-all duration-300`} 
                                                                style={{width: `${getSectionProgress(section)}%`}}
                                                            ></div>
                                                        </div>
                                                        <small className="text-gray-500 text-xs">
                                                            {section.documents.filter(doc => doc.uploadedFile && doc.label).length} of {section.documents.length} completed
                                                        </small>
                                                    </div>

                                                    {/* Examples */}
                                                    <div className="mb-3">
                                                        <h6 className="font-semibold mb-1 text-xs text-gray-500 uppercase">Examples:</h6>
                                                        <div className="flex flex-wrap gap-1">
                                                            {section.examples.map((example, idx) => (
                                                                <span key={idx} className={`${colors.bgLight} ${colors.text} px-1.5 py-0.5 rounded text-xs font-normal`}>
                                                                    {example}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Documents */}
                                                    <div className="space-y-2 mb-3">
                                                        {section.documents.map(doc => (
                                                            <div key={doc.id} className="border border-gray-300 rounded-lg p-2 bg-gray-50">
                                                                {/* Document Label */}
                                                                <div className="mb-2">
                                                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Document Name *</label>
                                                                    <input
                                                                        type="text"
                                                                        value={doc.label}
                                                                        onChange={(e) => updateDocumentInSection(section.value, doc.id, 'label', e.target.value)}
                                                                        placeholder={`e.g., ${section.examples[0]}`}
                                                                        className="w-full px-2 py-1 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                                        required
                                                                    />
                                                                </div>

                                                                {/* File Upload */}
                                                                {!doc.uploadedFile ? (
                                                                    <div className="border-2 border-dashed border-gray-300 rounded-lg p-2 text-center mb-2">
                                                                        <i className={`${section.icon} ${colors.text} mb-1 text-lg`}></i>
                                                                        <p className="text-xs text-gray-500 mb-2">JPEG, PNG, GIF, PDF (max 10MB)</p>
                                                                        
                                                                        <input
                                                                            type="file"
                                                                            ref={(el) => fileInputRefs.current[doc.id] = el}
                                                                            onChange={(e) => handleFileUpload(section.value, doc.id, e)}
                                                                            accept="image/*,application/pdf"
                                                                            className="hidden"
                                                                            id={`upload_${doc.id}`}
                                                                        />
                                                                        
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => fileInputRefs.current[doc.id]?.click()}
                                                                            className={`px-3 py-1 ${colors.bg} border-0 text-white rounded-lg ${colors.hover} transition-colors text-xs font-medium`}
                                                                        >
                                                                            <i className="fas fa-upload mr-1"></i>
                                                                            Choose File
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <div className={`${colors.bgLight} border ${colors.border} rounded-lg p-2 mb-2`}>
                                                                        <div className="flex items-center justify-between">
                                                                            <small className={`${colors.text} flex items-center text-xs`}>
                                                                                <i className="fas fa-check-circle mr-1"></i>
                                                                                File ready
                                                                            </small>
                                                                           
                                                                            <i className="fas fa-times text-gray-500 hover:text-gray-700 ml-2 text-xs pointer-events-auto" onClick={() => clearFile(section.value, doc.id)}></i>
                                                                        </div>
                                                                    </div>
                                                                )}

                                                                {/* Expiry Date */}
                                                                <div className="mb-2">
                                                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Expiry Date (Optional)</label>
                                                                    <input
                                                                        type="date"
                                                                        value={doc.expiryDate}
                                                                        onChange={(e) => updateDocumentInSection(section.value, doc.id, 'expiryDate', e.target.value)}
                                                                        className="w-full px-2 py-1 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                                                    />
                                                                </div>

                                                                {/* Remove Button */}
                                                                <div className="text-right">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => removeDocumentFromSection(section.value, doc.id)}
                                                                        className="px-2 py-1 border border-red-600 text-red-600 rounded-lg hover:bg-red-50 transition-colors text-xs font-medium"
                                                                    >
                                                                        <i className="fas fa-trash mr-1"></i>
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>

                                                    {/* Add Document Button */}
                                                    <button
                                                        type="button"
                                                        onClick={() => addDocumentToSection(section.value)}
                                                        className={`w-full px-3 py-1.5 border-2 ${colors.outline} rounded-lg transition-colors text-xs font-medium`}
                                                    >
                                                        <i className="fas fa-plus mr-1"></i>
                                                        Add {section.label}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Submit Section */}
                            <div className="bg-gray-50 border-0 shadow-md rounded-lg mt-3">
                                <div className="p-3 text-center">
                                    <div className="mb-3">
                                        <h5 className="font-bold mb-2 text-sm">
                                            <i className="fas fa-upload mr-1"></i>
                                            Ready to Submit
                                        </h5>
                                        <div className="w-full bg-gray-200 rounded-full h-2 max-w-md mx-auto">
                                            <div 
                                                className="bg-green-600 h-2 rounded-full transition-all duration-300" 
                                                style={{width: `${totalProgress}%`}}
                                            ></div>
                                        </div>
                                        <small className="text-gray-500 mt-2 block text-xs">
                                            {totalDocuments} documents ready for submission
                                        </small>
                                    </div>
                                    
                                    <button
                                        type="button"
                                        onClick={handleSubmit}
                                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                            totalDocuments > 0 
                                                ? 'bg-green-600 text-white hover:bg-green-700' 
                                                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                        }`}
                                        disabled={isSubmitting || totalDocuments === 0}
                                    >
                                        {isSubmitting ? (
                                            <>
                                                <span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" role="status"></span>
                                                Uploading Documents...
                                            </>
                                        ) : (
                                            <>
                                                <i className="fas fa-cloud-upload-alt mr-1"></i>
                                                Submit KYC Documents
                                            </>
                                        )}
                                    </button>
                                    
                                    {totalDocuments === 0 && (
                                        <div className="bg-blue-100 border border-blue-400 text-blue-700 px-3 py-2 rounded-lg mt-3 text-xs">
                                            <i className="fas fa-info-circle mr-1"></i>
                                            Please add at least one document to continue
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Guidelines Section */}
                            <div className="rounded-lg p-3 mt-3 bg-blue-100">
                                <h4 className="font-bold mb-3 text-center text-sm">
                                    <i className="fas fa-shield-check mr-2"></i>
                                    Document Upload Guidelines
                                </h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    <div className="bg-white border-0 shadow-md rounded-lg h-full">
                                        <div className="p-2">
                                            <h6 className="font-bold text-green-600 mb-2 text-xs">
                                                <i className="fas fa-file-check mr-1"></i>Accepted File Types
                                            </h6>
                                            <div className="flex flex-wrap gap-1">
                                                {['JPEG', 'PNG', 'GIF', 'PDF'].map(type => (
                                                    <span key={type} className="bg-green-50 text-green-600 px-2 py-1 rounded text-xs font-normal">
                                                        <i className="fas fa-check-circle mr-1"></i>{type}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-white border-0 shadow-md rounded-lg h-full">
                                        <div className="p-2">
                                            <h6 className="font-bold text-cyan-600 mb-2 text-xs">
                                                <i className="fas fa-ruler mr-1"></i>Requirements
                                            </h6>
                                            <ul className="list-none text-cyan-600 mb-0 space-y-1">
                                                <li className="text-xs">
                                                    <i className="fas fa-weight-hanging mr-1"></i>
                                                    Maximum file size: <strong>10MB</strong>
                                                </li>
                                                <li className="text-xs">
                                                    <i className="fas fa-eye text-cyan-600 mr-1"></i>
                                                    Documents must be <strong>clear and readable</strong>
                                                </li>
                                                <li className="text-xs">
                                                    <i className="fas fa-magic text-cyan-600 mr-1"></i>
                                                    Images will be <strong>automatically converted to PDF</strong>
                                                </li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="bg-blue-100 border border-blue-400 text-blue-700 px-3 py-2 rounded-lg mt-3">
                                <div className="flex items-center">
                                    <i className="fas fa-clock mr-2 text-lg text-blue-600"></i>
                                    <div>
                                        <h6 className="font-bold mb-1 text-xs">Processing Time</h6>
                                        <p className="mb-0 text-xs">
                                            Documents are reviewed within <strong>1-2 hours</strong>. 
                                            You'll be notified via email once verification is complete.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Success Modal */}
            {showSuccessModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm bg-black/50 p-4">
                    <div className="w-full max-w-lg mx-auto">
                        <div className="bg-white border-0 shadow-xl rounded-xl">
                            <div className="text-center p-6">
                                <div className="mb-4">
                                    {/* Success Animation */}
                                    <div className="mb-4">
                                        <div className="bg-green-100 rounded-full inline-flex items-center justify-center mb-2 relative" 
                                             style={{width: '70px', height: '70px'}}>
                                            <i className="fas fa-check-circle text-green-600 text-2xl"></i>
                                            <div className="absolute top-0 left-0 w-full h-full border-2 border-green-600 rounded-full opacity-25 animate-pulse"></div>
                                        </div>
                                    </div>
                                    
                                    {/* Thank You Message */}
                                    <h2 className="font-bold text-green-600 mb-2 text-2xl">
                                        <i className="fas fa-sparkles mr-2"></i>
                                        Thank You!
                                    </h2>
                                    <h4 className="text-gray-900 mb-3 text-base">Your KYC Documents Have Been Successfully Submitted</h4>
                                    
                                    {/* Summary Box */}
                                    <div className="bg-gray-50 rounded-lg p-4 mb-3">
                                        <div className="grid grid-cols-3 text-center gap-3">
                                            <div>
                                                <div className="text-green-600 font-bold text-2xl">{uploadedCount}</div>
                                                <small className="text-gray-500 text-xs">Documents Uploaded</small>
                                            </div>
                                            <div>
                                                <div className="text-cyan-600 font-bold text-2xl">1-2</div>
                                                <small className="text-gray-500 text-xs">Hours</small>
                                            </div>
                                            <div>
                                                <div className="text-yellow-600 font-bold text-2xl">24/7</div>
                                                <small className="text-gray-500 text-xs">Email Updates</small>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    {/* Information */}
                                    <p className="text-gray-500 mb-4 text-sm">
                                        Your documents are now under review by our verification team. 
                                        You will receive email updates throughout the process.
                                    </p>
                                    
                                    {/* Next Steps */}
                                    <div className="bg-cyan-50 rounded-lg p-4 mb-3">
                                        <h6 className="font-bold text-cyan-600 mb-3 text-sm">
                                            <i className="fas fa-list-check mr-2"></i>
                                            What's Next?
                                        </h6>
                                        <div className="grid grid-cols-1 md:grid-cols-2 text-left gap-3">
                                            <div className="flex items-start">
                                                <i className="fas fa-search text-cyan-600 mr-2 mt-0.5 text-sm"></i>
                                                <div>
                                                    <small className="font-semibold block text-xs">Document Review</small>
                                                    <small className="text-gray-500 text-xs">Our team will verify your documents</small>
                                                </div>
                                            </div>
                                            <div className="flex items-start">
                                                <i className="fas fa-envelope text-cyan-600 mr-2 mt-0.5 text-sm"></i>
                                                <div>
                                                    <small className="font-semibold block text-xs">Email Notification</small>
                                                    <small className="text-gray-500 text-xs">You'll receive verification results</small>
                                                </div>
                                            </div>
                                            <div className="flex items-start">
                                                <i className="fas fa-unlock text-cyan-600 mr-2 mt-0.5 text-sm"></i>
                                                <div>
                                                    <small className="font-semibold block text-xs">Account Activation</small>
                                                    <small className="text-gray-500 text-xs">Full trading access upon approval</small>
                                                </div>
                                            </div>
                                            <div className="flex items-start">
                                                <i className="fas fa-chart-line text-cyan-600 mr-2 mt-0.5 text-sm"></i>
                                                <div>
                                                    <small className="font-semibold block text-xs">Start Trading</small>
                                                    <small className="text-gray-500 text-xs">Access full platform features</small>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    {/* Redirect Notice */}
                                    <div className="bg-blue-50 rounded-lg p-3 mb-3">
                                        <p className="text-blue-600 mb-2 font-medium text-sm">
                                            <i className="fas fa-arrow-right mr-2"></i>
                                            <strong>Redirecting to Client Portal...</strong>
                                        </p>
                                        <div className="flex justify-center items-center gap-2 mb-3">
                                            <div className="inline-block w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" role="status"></div>
                                            <span className="text-blue-600 text-sm">
                                                Redirecting in <span className="font-bold">{countdown}</span> seconds
                                            </span>
                                        </div>
                                        <button 
                                            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-xs font-medium w-full"
                                            onClick={() => window.location.href = `${clientPortalUrl}/login`}
                                        >
                                            <i className="fas fa-external-link-alt mr-2"></i>
                                            Go to Client Portal Now
                                        </button>
                                    </div>
                                    
                                    {/* Support Contact */}
                                    <p className="text-gray-500 text-xs mb-0">
                                        <i className="fas fa-headset mr-1"></i>
                                        Need help? Contact our support team at{' '}
                                        <a href={`mailto:${settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}`} className="text-blue-600 hover:underline">
                                          {settings?.notifications?.supportTeamEmail || 'support@riverprime.eu'}
                                        </a>
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default KYCUpload;
