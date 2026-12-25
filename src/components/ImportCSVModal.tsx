import Icon from './Icon';
import { useState, useRef, useCallback } from 'react';
import PersonBadge from './PersonBadge';
import { parseSnapshotCsv } from '../utils/parseSnapshotCsv';

interface ImportResult {
    success: number;
    failed: number;
    errors: string[];
}

interface ImportCSVModalProps {
    isOpen: boolean;
    onClose: () => void;
    assetName: string;
    ownerName?: string;
    onImport: (
        snapshots: { date: string; value: number; investmentChange: number; notes: string }[]
    ) => Promise<ImportResult>;
}

export default function ImportCSVModal({
    isOpen,
    onClose,
    assetName,
    ownerName,
    onImport,
}: ImportCSVModalProps) {
    const [isDragging, setIsDragging] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const resetState = () => {
        setResult(null);
        setIsProcessing(false);
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    const processFile = useCallback(
        async (file: File) => {
            if (!file.name.endsWith('.csv')) {
                setResult({ success: 0, failed: 1, errors: ['File must be a CSV file'] });
                return;
            }

            setIsProcessing(true);
            try {
                const text = await file.text();
                const snapshots = parseSnapshotCsv(text);

                if (snapshots.length === 0) {
                    setResult({
                        success: 0,
                        failed: 0,
                        errors: ['No valid entries found in the file'],
                    });
                    return;
                }

                const importResult = await onImport(snapshots);
                setResult(importResult);
            } catch {
                setResult({ success: 0, failed: 1, errors: ['Failed to process file'] });
            } finally {
                setIsProcessing(false);
            }
        },
        [onImport]
    );

    /* Logic moved outside component */

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragging(false);

            const file = e.dataTransfer.files[0];
            if (file) processFile(file);
        },
        [processFile]
    );

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) processFile(file);
        e.target.value = '';
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={handleClose}>
            <div className="modal import-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">Import Snapshots</h2>
                    <button className="modal-close" aria-label="Close modal" onClick={handleClose}>
                        <Icon name="close" />
                    </button>
                </div>

                <div className="modal-body">
                    <p className="import-asset-name">
                        Importing to: <strong>{assetName}</strong>
                        {ownerName && (
                            <PersonBadge name={ownerName} className="import-owner-badge" />
                        )}
                    </p>

                    {!result ? (
                        <>
                            <div className="import-instructions">
                                <h4>CSV File Format</h4>
                                <p>Your CSV file should have the following columns:</p>
                                <div className="csv-example">
                                    <code>Date,Value,Invested,Notes</code>
                                    <code>2024-01-15,10000,5000,"Initial deposit"</code>
                                    <code>15/02/2024,10500,0,"Monthly update"</code>
                                    <code>2024-03-15,11000,1000,"Added funds"</code>
                                </div>
                                <ul className="import-tips">
                                    <li>
                                        <strong>Date:</strong> YYYY-MM-DD, DD/MM/YYYY, or MM/DD/YYYY
                                    </li>
                                    <li>
                                        <strong>Value:</strong> Current value at snapshot date
                                        (required)
                                    </li>
                                    <li>
                                        <strong>Invested:</strong> Positive = added, Negative =
                                        withdrawn
                                    </li>
                                    <li>
                                        <strong>Notes:</strong> Optional description
                                    </li>
                                </ul>
                            </div>

                            <div
                                className={`drop-zone ${isDragging ? 'dragging' : ''} ${isProcessing ? 'processing' : ''}`}
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onClick={() => !isProcessing && fileInputRef.current?.click()}
                            >
                                {isProcessing ? (
                                    <>
                                        <div className="spinner small"></div>
                                        <span>Processing...</span>
                                    </>
                                ) : (
                                    <>
                                        <Icon
                                            name="fileSpreadsheet"
                                            size={28}
                                            className="drop-icon"
                                        />
                                        <span>Drag & drop CSV file here</span>
                                        <span className="drop-or">or</span>
                                        <span className="drop-browse">Click to browse</span>
                                    </>
                                )}
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".csv"
                                onChange={handleFileSelect}
                                style={{ display: 'none' }}
                            />
                        </>
                    ) : (
                        <div className="import-result">
                            <div
                                className={`result-summary ${result.success > 0 ? 'success' : 'error'}`}
                            >
                                {result.success > 0 && (
                                    <div className="result-item success">
                                        <Icon name="check" size={16} className="result-icon" />
                                        <span>
                                            {result.success} snapshot
                                            {result.success !== 1 ? 's' : ''} imported successfully
                                        </span>
                                    </div>
                                )}
                                {result.failed > 0 && (
                                    <div className="result-item error">
                                        <Icon name="close" size={16} className="result-icon" />
                                        <span>
                                            {result.failed} snapshot{result.failed !== 1 ? 's' : ''}{' '}
                                            failed
                                        </span>
                                    </div>
                                )}
                                {result.errors.length > 0 && (
                                    <div className="result-errors">
                                        {result.errors.map((err, i) => (
                                            <p key={i}>{err}</p>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={resetState}>
                                    Import Another
                                </button>
                                <button className="btn-primary" onClick={handleClose}>
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
