"""
Quick test for the Azure gpt-4o-mini-transcribe STT model.
Run from the backend/ folder with the venv active:

    python test_asr.py                        # records 5 seconds from mic
    python test_asr.py --file path/to/audio   # transcribes an existing file
"""

import argparse
import sys
import wave
import io

# --- Load .env so config works without uvicorn ---
from dotenv import load_dotenv
load_dotenv()

from app.config import settings
from openai import AzureOpenAI

client = AzureOpenAI(
    azure_endpoint=settings.AZURE_SPEECH_ENDPOINT,
    api_key=settings.AZURE_SPEECH_API_KEY,
    api_version=settings.AZURE_SPEECH_API_VERSION,
)


def transcribe_bytes(audio_bytes: bytes, filename: str = "audio.wav") -> str:
    buf = io.BytesIO(audio_bytes)
    buf.name = filename
    result = client.audio.transcriptions.create(
        model=settings.AZURE_STT_DEPLOYMENT,
        file=buf,
    )
    return result.text


def record_mic(seconds: int = 5) -> bytes:
    try:
        import pyaudio
    except ImportError:
        print("pyaudio not installed. Install it with:  pip install pyaudio")
        print("Or use --file to test with an existing audio file instead.")
        sys.exit(1)

    RATE, CHUNK, CHANNELS = 16000, 1024, 1
    p = pyaudio.PyAudio()
    stream = p.open(format=pyaudio.paInt16, channels=CHANNELS, rate=RATE, input=True, frames_per_buffer=CHUNK)

    print(f"Recording for {seconds} seconds... Speak now!")
    frames = [stream.read(CHUNK) for _ in range(int(RATE / CHUNK * seconds))]
    print("Done recording.")

    stream.stop_stream(); stream.close(); p.terminate()

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(p.get_sample_size(pyaudio.paInt16))
        wf.setframerate(RATE)
        wf.writeframes(b"".join(frames))
    return buf.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", help="Path to an audio file to transcribe instead of recording")
    parser.add_argument("--seconds", type=int, default=5, help="Seconds to record (default 5)")
    args = parser.parse_args()

    if args.file:
        with open(args.file, "rb") as f:
            audio = f.read()
        filename = args.file
    else:
        audio = record_mic(args.seconds)
        filename = "audio.wav"

    print("\nSending to Azure gpt-4o-mini-transcribe...")
    transcript = transcribe_bytes(audio, filename)
    print(f"\nTranscript: {transcript}")
