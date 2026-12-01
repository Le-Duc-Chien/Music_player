-- AlterTable
ALTER TABLE "songs" ADD COLUMN     "album_artist" VARCHAR(200),
ADD COLUMN     "bitrate" INTEGER,
ADD COLUMN     "embedded_cover_path" TEXT,
ADD COLUMN     "manual_cover_path" TEXT,
ADD COLUMN     "original_album_title" VARCHAR(200),
ADD COLUMN     "sample_rate" INTEGER;
