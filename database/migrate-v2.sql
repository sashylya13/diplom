USE TrainingDiary;
GO

IF COL_LENGTH('dbo.Users', 'MonthlyGoal') IS NULL
  ALTER TABLE dbo.Users ADD MonthlyGoal INT NOT NULL CONSTRAINT DF_Users_MonthlyGoal DEFAULT 10;
GO

IF COL_LENGTH('dbo.Users', 'LastDailyBonusDate') IS NULL
  ALTER TABLE dbo.Users ADD LastDailyBonusDate DATE NULL;
GO

IF COL_LENGTH('dbo.Exercises', 'MuscleZone') IS NULL
  ALTER TABLE dbo.Exercises ADD MuscleZone NVARCHAR(32) NULL;
GO

PRINT N'Миграция v2 выполнена.';
GO
