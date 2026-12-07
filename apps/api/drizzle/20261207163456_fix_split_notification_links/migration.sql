-- Split notifications used to link to a page that doesn't exist.
UPDATE "notifications" SET "link" = '/transactions' WHERE "link" LIKE '/transactions/runs/%';
