/* Training Diary — схема для диплома (простые числовые Id, пароль без хеша) */

IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = N'TrainingDiary')
BEGIN
  CREATE DATABASE TrainingDiary COLLATE Cyrillic_General_CI_AS;
END
GO

USE TrainingDiary;
GO

IF OBJECT_ID(N'dbo.Leaderboard', N'V') IS NOT NULL DROP VIEW dbo.Leaderboard;
IF OBJECT_ID(N'dbo.UserAchievements', N'U') IS NOT NULL DROP TABLE dbo.UserAchievements;
IF OBJECT_ID(N'dbo.Exercises', N'U') IS NOT NULL DROP TABLE dbo.Exercises;
IF OBJECT_ID(N'dbo.Workouts', N'U') IS NOT NULL DROP TABLE dbo.Workouts;
IF OBJECT_ID(N'dbo.AchievementDefs', N'U') IS NOT NULL DROP TABLE dbo.AchievementDefs;
IF OBJECT_ID(N'dbo.Users', N'U') IS NOT NULL DROP TABLE dbo.Users;
GO

CREATE TABLE dbo.Users (
  Id         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
  Login      NVARCHAR(100)     NOT NULL,
  Password   NVARCHAR(100)     NOT NULL,
  Nickname   NVARCHAR(100)     NOT NULL,
  Email      NVARCHAR(200)     NULL,
  Phone      NVARCHAR(50)      NULL,
  BirthDate  DATE              NULL,
  AvatarId   NVARCHAR(32)      NOT NULL CONSTRAINT DF_Users_Avatar DEFAULT N'lift',
  WeeklyGoal INT               NOT NULL CONSTRAINT DF_Users_WeeklyGoal DEFAULT 3,
  MonthlyGoal INT              NOT NULL CONSTRAINT DF_Users_MonthlyGoal DEFAULT 10,
  LastDailyBonusDate DATE      NULL,
  WeightKg    FLOAT            NULL,
  HeightCm    INT              NULL,
  Gender      NVARCHAR(10)     NULL CONSTRAINT DF_Users_Gender DEFAULT N'male',
  ActivityLevel NVARCHAR(20)   NULL CONSTRAINT DF_Users_Activity DEFAULT N'moderate',
  NutritionGoal NVARCHAR(20)   NULL CONSTRAINT DF_Users_NutGoal DEFAULT N'maintain',
  Xp         INT               NOT NULL CONSTRAINT DF_Users_Xp DEFAULT 0,
  Level      INT               NOT NULL CONSTRAINT DF_Users_Level DEFAULT 1,
  CreatedAt  DATETIME2(0)      NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT UQ_Users_Login UNIQUE (Login)
);
GO

CREATE TABLE dbo.Workouts (
  Id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Workouts PRIMARY KEY,
  UserId      INT               NOT NULL,
  WorkoutDate DATE              NOT NULL,
  Title       NVARCHAR(200)     NOT NULL,
  Notes       NVARCHAR(MAX)     NULL,
  CreatedAt   DATETIME2(0)      NOT NULL CONSTRAINT DF_Workouts_CreatedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_Workouts_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
CREATE INDEX IX_Workouts_UserDate ON dbo.Workouts(UserId, WorkoutDate DESC);
GO

CREATE TABLE dbo.Exercises (
  Id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Exercises PRIMARY KEY,
  WorkoutId INT             NOT NULL,
  SortOrder INT             NOT NULL CONSTRAINT DF_Exercises_Sort DEFAULT 0,
  Name      NVARCHAR(200)   NOT NULL,
  Sets      INT             NOT NULL CONSTRAINT DF_Exercises_Sets DEFAULT 0,
  Reps      INT             NOT NULL CONSTRAINT DF_Exercises_Reps DEFAULT 0,
  Weight     FLOAT           NOT NULL CONSTRAINT DF_Exercises_Weight DEFAULT 0,
  MuscleZone NVARCHAR(32)    NULL,
  CONSTRAINT FK_Exercises_Workout FOREIGN KEY (WorkoutId) REFERENCES dbo.Workouts(Id) ON DELETE CASCADE
);
CREATE INDEX IX_Exercises_Workout ON dbo.Exercises(WorkoutId, SortOrder);
GO

CREATE TABLE dbo.AchievementDefs (
  Code        NVARCHAR(64)  NOT NULL CONSTRAINT PK_AchievementDefs PRIMARY KEY,
  Title       NVARCHAR(200) NOT NULL,
  Description NVARCHAR(500) NOT NULL,
  Emoji       NVARCHAR(16)  NOT NULL,
  XpReward    INT           NOT NULL CONSTRAINT DF_AchievementDefs_Xp DEFAULT 50,
  SortOrder   INT           NOT NULL CONSTRAINT DF_AchievementDefs_Sort DEFAULT 0
);
GO

CREATE TABLE dbo.UserAchievements (
  UserId          INT NOT NULL,
  AchievementCode NVARCHAR(64) NOT NULL,
  UnlockedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_UserAchievements_UnlockedAt DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_UserAchievements PRIMARY KEY (UserId, AchievementCode),
  CONSTRAINT FK_UserAchievements_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE,
  CONSTRAINT FK_UserAchievements_Def FOREIGN KEY (AchievementCode) REFERENCES dbo.AchievementDefs(Code)
);
GO

CREATE TABLE dbo.NutritionEntries (
  Id        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_NutritionEntries PRIMARY KEY,
  UserId    INT NOT NULL,
  LogDate   DATE NOT NULL,
  LoggedAt  DATETIME2(0) NOT NULL CONSTRAINT DF_NutritionEntries_Logged DEFAULT SYSUTCDATETIME(),
  Title     NVARCHAR(200) NOT NULL,
  Calories  INT NOT NULL CONSTRAINT DF_NutritionEntries_Cal DEFAULT 0,
  ProteinG  INT NOT NULL CONSTRAINT DF_NutritionEntries_Prot DEFAULT 0,
  FatG      INT NOT NULL CONSTRAINT DF_NutritionEntries_Fat DEFAULT 0,
  CarbsG    INT NOT NULL CONSTRAINT DF_NutritionEntries_Carb DEFAULT 0,
  CONSTRAINT FK_NutritionEntries_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
CREATE INDEX IX_NutritionEntries_UserDate ON dbo.NutritionEntries(UserId, LogDate DESC, LoggedAt DESC);
GO

CREATE TABLE dbo.NutritionLogs (
  UserId      INT NOT NULL,
  LogDate     DATE NOT NULL,
  Calories    INT NOT NULL CONSTRAINT DF_Nutrition_Cal DEFAULT 0,
  ProteinG    INT NOT NULL CONSTRAINT DF_Nutrition_Prot DEFAULT 0,
  FatG        INT NOT NULL CONSTRAINT DF_Nutrition_Fat DEFAULT 0,
  CarbsG      INT NOT NULL CONSTRAINT DF_Nutrition_Carb DEFAULT 0,
  WaterMl     INT NOT NULL CONSTRAINT DF_Nutrition_Water DEFAULT 0,
  Supplements NVARCHAR(500) NULL,
  Notes       NVARCHAR(MAX) NULL,
  UpdatedAt   DATETIME2(0) NOT NULL CONSTRAINT DF_Nutrition_Upd DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_NutritionLogs PRIMARY KEY (UserId, LogDate),
  CONSTRAINT FK_NutritionLogs_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
GO

CREATE TABLE dbo.RecoveryLogs (
  UserId        INT NOT NULL,
  LogDate       DATE NOT NULL,
  SleepHours    FLOAT NOT NULL CONSTRAINT DF_Recovery_SleepH DEFAULT 0,
  SleepQuality  TINYINT NOT NULL CONSTRAINT DF_Recovery_SleepQ DEFAULT 3,
  EnergyLevel   TINYINT NOT NULL CONSTRAINT DF_Recovery_Energy DEFAULT 3,
  Hrv           INT NULL,
  Notes         NVARCHAR(MAX) NULL,
  UpdatedAt     DATETIME2(0) NOT NULL CONSTRAINT DF_Recovery_Upd DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_RecoveryLogs PRIMARY KEY (UserId, LogDate),
  CONSTRAINT FK_RecoveryLogs_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
GO

CREATE TABLE dbo.PainNotes (
  Id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PainNotes PRIMARY KEY,
  UserId      INT NOT NULL,
  LogDate     DATE NOT NULL,
  Zone        NVARCHAR(32) NULL,
  PainLevel   TINYINT NOT NULL CONSTRAINT DF_Pain_Level DEFAULT 3,
  Description NVARCHAR(300) NOT NULL,
  CreatedAt   DATETIME2(0) NOT NULL CONSTRAINT DF_Pain_Created DEFAULT SYSUTCDATETIME(),
  CONSTRAINT FK_PainNotes_User FOREIGN KEY (UserId) REFERENCES dbo.Users(Id) ON DELETE CASCADE
);
CREATE INDEX IX_PainNotes_UserDate ON dbo.PainNotes(UserId, LogDate DESC);
GO

CREATE VIEW dbo.Leaderboard AS
SELECT
  u.Id,
  u.Nickname,
  u.Login,
  u.AvatarId,
  u.Xp,
  u.Level,
  (SELECT COUNT(*) FROM dbo.UserAchievements ua WHERE ua.UserId = u.Id) AS AchievementCount,
  (SELECT COUNT(*) FROM dbo.Workouts w WHERE w.UserId = u.Id) AS WorkoutCount
FROM dbo.Users u;
GO

PRINT N'Схема готова. Выполните seed.sql и demo-user.sql';
GO
