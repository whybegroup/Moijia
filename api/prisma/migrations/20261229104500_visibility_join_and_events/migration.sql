UPDATE "groups" SET "requireApprovalToJoin" = CASE WHEN "isPublic" = 1 THEN 0 ELSE 1 END;
UPDATE "events" SET "isPublic" = COALESCE((SELECT "isPublic" FROM "groups" WHERE "groups"."id" = "events"."groupId"), 0);
