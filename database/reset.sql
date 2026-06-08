USE master;
GO

IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'TrainingDiary')
BEGIN
  ALTER DATABASE TrainingDiary SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
  DROP DATABASE TrainingDiary;
END
GO

PRINT N'База TrainingDiary удалена. Запустите schema.sql и seed.sql.';
GO
