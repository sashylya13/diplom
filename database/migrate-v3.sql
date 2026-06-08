/* Питание, восстановление, заметки о боли — migrate v3 */
USE TrainingDiary;
GO

IF OBJECT_ID(N'dbo.NutritionLogs', N'U') IS NULL
BEGIN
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
END
GO

IF OBJECT_ID(N'dbo.RecoveryLogs', N'U') IS NULL
BEGIN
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
END
GO

IF OBJECT_ID(N'dbo.PainNotes', N'U') IS NULL
BEGIN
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
END
GO
