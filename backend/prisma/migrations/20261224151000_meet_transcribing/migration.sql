-- Zecro Meet: whether live captions / transcription are on in a meeting.
ALTER TABLE "Meeting" ADD COLUMN "transcribing" BOOLEAN NOT NULL DEFAULT false;
