"use client";

interface Props {
  transcript: string;
  onAccept: () => void;
  onReRecord: () => void;
}

export default function TranscriptConfirm({ transcript, onAccept, onReRecord }: Props) {
  return (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 space-y-4">
      <div>
        <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">We heard</p>
        <p className="text-gray-800 leading-relaxed">&quot;{transcript}&quot;</p>
      </div>
      <div className="flex gap-3">
        <button
          onClick={onAccept}
          className="flex-1 py-2 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 transition-colors"
        >
          Accept & Continue
        </button>
        <button
          onClick={onReRecord}
          className="flex-1 py-2 rounded-lg border border-gray-300 text-gray-700 font-medium hover:bg-gray-100 transition-colors"
        >
          Re-record
        </button>
      </div>
    </div>
  );
}
