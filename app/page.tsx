'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SummaryResult } from '../lib/summarize';
import { summarizeText } from '../lib/summarize';

type PdfModule = typeof import('pdfjs-dist');

type ExtractionState = 'idle' | 'loading' | 'ready' | 'error';

const workerVersion = '3.11.174';
const workerSrc = `https://unpkg.com/pdfjs-dist@${workerVersion}/build/pdf.worker.min.js`;

export default function Home() {
  const [pdfjs, setPdfjs] = useState<PdfModule | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [summaryTargetSentences, setSummaryTargetSentences] = useState(7);
  const [summaryResult, setSummaryResult] = useState<SummaryResult | null>(null);
  const [status, setStatus] = useState<ExtractionState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [wordCount, setWordCount] = useState<number>(0);

  useEffect(() => {
    let mounted = true;

    const loadPdfJs = async () => {
      try {
        const module = await import('pdfjs-dist');
        module.GlobalWorkerOptions.workerSrc = workerSrc;
        if (mounted) {
          setPdfjs(module);
        }
      } catch (err) {
        if (mounted) {
          setError('Failed to initialize PDF parser. Please refresh and try again.');
        }
      }
    };

    loadPdfJs();

    return () => {
      mounted = false;
    };
  }, []);

  const isSummarizeDisabled = useMemo(() => {
    return status !== 'ready' || !extractedText.trim();
  }, [status, extractedText]);

  const handleFileInput = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        return;
      }

      if (!file.type.includes('pdf')) {
        setError('Please upload a valid PDF file.');
        setStatus('error');
        return;
      }

      if (!pdfjs) {
        setError('PDF engine not ready yet. Please wait a moment and retry.');
        return;
      }

      setError(null);
      setStatus('loading');
      setSummaryResult(null);
      setFileName(file.name);

      try {
        const buffer = await file.arrayBuffer();
        const loadingTask = pdfjs.getDocument({ data: buffer });
        const doc = await loadingTask.promise;

        const textChunks: string[] = [];

        for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
          const page = await doc.getPage(pageNumber);
          const content = await page.getTextContent();
          const tokens = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .filter(Boolean)
            .join(' ');
          textChunks.push(tokens);
        }

        const fullText = textChunks.join('\n\n').replace(/\s+/g, ' ').trim();
        setExtractedText(fullText);
        setWordCount(fullText.split(/\s+/).length);
        setPageCount(doc.numPages);
        setStatus('ready');
      } catch (err) {
        console.error(err);
        setError('Something went wrong while reading the PDF. Please try another file.');
        setStatus('error');
      }
    },
    [pdfjs]
  );

  const handleSummarize = useCallback(() => {
    if (!extractedText.trim()) {
      setError('There is no text to summarize.');
      return;
    }
    setError(null);
    const result = summarizeText(extractedText, summaryTargetSentences);
    setSummaryResult(result);
  }, [extractedText, summaryTargetSentences]);

  const renderStatus = () => {
    if (status === 'loading') {
      return 'Extracting text from your PDF. This may take a moment for large books...';
    }
    if (status === 'ready' && fileName) {
      return `Ready! Extracted ${wordCount.toLocaleString()} words from ${fileName}`;
    }
    if (status === 'error' && error) {
      return error;
    }
    return 'Upload your PDF book to begin.';
  };

  return (
    <main>
      <section className="card">
        <header>
          <span className="badge">
            <UploadIcon />
            Instant PDF Summaries
          </span>
          <h1>Summarize any PDF book in minutes</h1>
          <p>
            Drop in your book, choose how concise you want the summary to be, and generate a
            high-impact overview powered by extractive AI heuristics.
          </p>
        </header>

        <label className="input">
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileInput}
            style={{ display: 'none' }}
          />
          Click to upload your PDF book or drag it here
        </label>

        <p style={{ marginTop: '16px', fontSize: '14px', color: 'var(--muted)' }}>{renderStatus()}</p>

        <div className="controls">
          <label>
            Target summary sentences: <strong>{summaryTargetSentences}</strong>
            <input
              type="range"
              min={3}
              max={15}
              value={summaryTargetSentences}
              onChange={(event) => setSummaryTargetSentences(Number(event.target.value))}
              disabled={status === 'loading'}
            />
          </label>
          <label>
            Extract preview
            <textarea
              value={extractedText.slice(0, 750)}
              readOnly
              placeholder="Your extracted text preview will appear here."
              style={{
                minHeight: '120px',
                width: '100%',
                resize: 'vertical',
                borderRadius: '12px',
                border: '1px solid var(--panel-border)',
                padding: '12px',
                fontSize: '14px',
                color: 'var(--muted)'
              }}
            />
          </label>
        </div>

        <button className="cta" onClick={handleSummarize} disabled={isSummarizeDisabled}>
          Generate Summary
        </button>

        {summaryResult && (
          <div className="summary">
            <div className="meta">
              <span>
                <BookIcon />
                Pages: {pageCount}
              </span>
              <span>
                <WordsIcon />
                Words: {wordCount.toLocaleString()}
              </span>
              <span>
                <CompressIcon />
                Compression: {(summaryResult.stats.compressionRatio * 100).toFixed(1)}%
              </span>
            </div>
            <textarea value={summaryResult.summary} readOnly />
            <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
              Tip: Copy this summary into your notes app, or rerun with a different sentence target for
              alternative cuts.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

const UploadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 3a1 1 0 0 1 .894.553l2 4a1 1 0 0 1-.276 1.196A1 1 0 0 1 13 9h-2a1 1 0 0 1-.618-1.786 1 1 0 0 1 .276-1.196l2-2a1 1 0 0 1 .342-.208L12 3Zm-7 9a1 1 0 0 1 1 1v5h12v-5a1 1 0 1 1 2 0v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5a1 1 0 0 1 1-1Zm7-7a1 1 0 0 1 .117 1.993L12 7H8a1 1 0 0 1-.117-1.993L8 5h4Zm-1.293 9.293a1 1 0 0 1 1.32-.083l.094.083L12 17.586l1.879-1.88a1 1 0 0 1 1.497 1.32l-.083.094-3.172 3.172a1 1 0 0 1-1.32.083l-.094-.083-3.172-3.172a1 1 0 0 1 1.32-1.497l.094.083L12 17.586l-1.293-1.293Z" />
  </svg>
);

const BookIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4.5a.5.5 0 0 0 .5-.5V5a1 1 0 0 0-1-1H6Zm8.5 0H13a1 1 0 0 0-1 1v14.5a.5.5 0 0 0 .5.5H18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.5Z" />
  </svg>
);

const WordsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M4 5a1 1 0 0 1 .117 1.993L4 7H3a1 1 0 0 1-.117-1.993L3 5h1Zm4 0a1 1 0 0 1 .117 1.993L8 7H6a1 1 0 0 1-.117-1.993L6 5h2Zm4 0a1 1 0 0 1 .117 1.993L12 7H10a1 1 0 0 1-.117-1.993L10 5h2Zm6 0a1 1 0 0 1 .117 1.993L18 7H14a1 1 0 0 1-.117-1.993L14 5h4ZM4 11a1 1 0 0 1 .117 1.993L4 13H3a1 1 0 0 1-.117-1.993L3 11h1Zm4 0a1 1 0 0 1 .117 1.993L8 13H6a1 1 0 0 1-.117-1.993L6 11h2Zm4 0a1 1 0 0 1 .117 1.993L12 13H10a1 1 0 0 1-.117-1.993L10 11h2Zm6 0a1 1 0 0 1 .117 1.993L18 13H14a1 1 0 0 1-.117-1.993L14 11h4ZM4 17a1 1 0 0 1 .117 1.993L4 19H3a1 1 0 0 1-.117-1.993L3 17h1Zm4 0a1 1 0 0 1 .117 1.993L8 19H6a1 1 0 0 1-.117-1.993L6 17h2Zm4 0a1 1 0 0 1 .117 1.993L12 19H10a1 1 0 0 1-.117-1.993L10 17h2Zm6 0a1 1 0 0 1 .117 1.993L18 19H14a1 1 0 0 1-.117-1.993L14 17h4Z" />
  </svg>
);

const CompressIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2a1 1 0 0 1 .993.883L13 3v6h2.5a1 1 0 0 1 .83 1.556l-.071.084-3.5 4a1 1 0 0 1-1.498 0l-3.5-4a1 1 0 0 1 .671-1.64L8.5 9H11V3a1 1 0 0 1 1-1Zm6 12a1 1 0 0 1 .993.883L19 15v6a1 1 0 0 1-1.993.117L17 21v-6a1 1 0 0 1 1-1ZM7 15a1 1 0 0 1 .993.883L8 16v6a1 1 0 0 1-1.993.117L6 22v-6a1 1 0 0 1 1-1Z" />
  </svg>
);
