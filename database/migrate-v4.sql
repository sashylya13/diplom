/* Профиль тела + пошаговое питание — migrate v4 */
USE TrainingDiary;
GO

IF COL_LENGTH('dbo.Users', 'WeightKg') IS NULL
  ALTER TABLE dbo.Users ADD WeightKg FLOAT NULL;
IF COL_LENGTH('dbo.Users', 'HeightCm') IS NULL
  ALTER TABLE dbo.Users ADD HeightCm INT NULL;
IF COL_LENGTH('dbo.Users', 'Gender') IS NULL
  ALTER TABLE dbo.Users ADD Gender NVARCHAR(10) NULL CONSTRAINT DF_Users_Gender DEFAULT N'male';
IF COL_LENGTH('dbo.Users', 'ActivityLevel') IS NULL
  ALTER TABLE dbo.Users ADD ActivityLevel NVARCHAR(20) NULL CONSTRAINT DF_Users_Activity DEFAULT N'moderate';
IF COL_LENGTH('dbo.Users', 'NutritionGoal') IS NULL
  ALTER TABLE dbo.Users ADD NutritionGoal NVARCHAR(20) NULL CONSTRAINT DF_Users_NutGoal DEFAULT N'maintain';
GO

IF OBJECT_ID(N'dbo.NutritionEntries', N'U') IS NULL
BEGIN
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
END
GO
