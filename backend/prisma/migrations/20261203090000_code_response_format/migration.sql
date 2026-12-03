-- The approval reply names the enrollee: Kadchma/AL-IHSANTPA/Lawal Anas/001009/Code approved
UPDATE "message_templates"
SET "body" = '{scheme}/{tpa}/{enrollee_name}/{code_number}/{decision}'
WHERE "name" = 'Code approved' AND "body" = '{scheme} {tpa}/{receiving_facility}/{code_number}/{decision}';
