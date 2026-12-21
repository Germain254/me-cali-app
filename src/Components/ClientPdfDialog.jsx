import React, { useState } from 'react';

const ClientPdfDialog = ({
  clientName,
  documentName,
  initialComment,
  onCancel,
  onDownload,
}) => {
  const [comment, setComment] = useState(initialComment);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsDownloading(true);
    setError('');
    try {
      await onDownload(comment.trim());
      onCancel();
    } catch (downloadError) {
      console.error(`Unable to create ${documentName.toLocaleLowerCase()} PDF.`, downloadError);
      setError(downloadError.message || 'The PDF could not be created. Try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="client-pdf-dialog-backdrop">
      <section
        className="client-pdf-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="client-pdf-dialog-heading"
      >
        <form onSubmit={handleSubmit}>
          <h2 id="client-pdf-dialog-heading">Download {documentName}</h2>
          <p>Prepare a PDF for {clientName}. You can edit the note before downloading.</p>
          {error && <p className="attendance-alert" role="alert">{error}</p>}
          <label htmlFor="client-pdf-comment">Comment for client</label>
          <textarea
            id="client-pdf-comment"
            rows="4"
            maxLength="500"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
          <div className="client-pdf-dialog-actions">
            <button type="button" className="attendance-secondary-button" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="attendance-primary-button" disabled={isDownloading}>
              {isDownloading ? 'Creating PDF…' : 'Download PDF'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default ClientPdfDialog;
