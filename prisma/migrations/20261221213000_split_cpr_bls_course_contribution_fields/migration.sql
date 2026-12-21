-- AlterTable
ALTER TABLE "IAPAlsBlsCourseContribution" ALTER COLUMN "cprBlsAwarenessProgrammesLast2Years" DROP NOT NULL,
ADD COLUMN     "cprBlsMassAwarenessCoursesLast2Years" INTEGER,
ADD COLUMN     "cprBlsMassAwarenessCoursesLifetime" INTEGER,
ADD COLUMN     "cprBlsProviderCoursesLast2Years" INTEGER,
ADD COLUMN     "cprBlsProviderCoursesLifetime" INTEGER;
