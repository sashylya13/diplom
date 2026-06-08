USE TrainingDiary;
GO

MERGE dbo.AchievementDefs AS t
USING (VALUES
  (N'first',       N'Первый шаг',           N'Добавь первую тренировку',                    N'🎉',  50,  10),
  (N'five',        N'В ритме',              N'5 тренировок в дневнике',                     N'📅',  75,  20),
  (N'ten',         N'Десятка',              N'10 тренировок',                               N'🔟', 100,  30),
  (N'twenty',      N'Постоянство',          N'20 тренировок',                               N'💎', 150,  40),
  (N'volume10k',   N'Тяжёлая артиллерия',   N'Суммарный объём 10 000+',                     N'⚡', 100,  50),
  (N'volume50k',   N'Титан',                N'Суммарный объём 50 000+',                     N'🏔️', 200,  60),
  (N'streak3',     N'Три подряд',           N'Серия из 3 дней с тренировками',              N'🔗',  80,  70),
  (N'streak7',     N'Железная неделя',      N'Серия из 7 дней',                             N'🛡️', 150,  80),
  (N'streak14',    N'Две недели огня',      N'Серия из 14 дней',                            N'🔥', 300,  90),
  (N'weeklyGoal',  N'План выполнен',        N'Достигни цели тренировок на неделю',          N'✅',  60, 100),
  (N'legs10',      N'Мастер ног',           N'10 тренировок с акцентом на ноги',            N'🦵', 200, 110),
  (N'chest5',      N'Грудной день',         N'5 тренировок с акцентом на грудь',            N'💪', 120, 120),
  (N'back5',       N'Сила спины',           N'5 тренировок с акцентом на спину',            N'🧲', 120, 130),
  (N'cardio5',     N'Кардио-зона',          N'5 кардио-тренировок',                         N'❤️', 100, 140),
  (N'core5',       N'Стальной пресс',       N'5 тренировок на пресс/кор',                   N'🎯', 100, 150),
  (N'notes5',      N'Дневник мыслей',       N'5 тренировок с заметками',                    N'📝',  50, 160),
  (N'earlyBird',   N'Ранняя пташка',        N'5 тренировок до 10:00 (по дате записи)',      N'🌅',  80, 170),
  (N'variety4',    N'Универсал',            N'4 разные зоны мышц за неделю',                N'🌈', 150, 180)
) AS s (Code, Title, Description, Emoji, XpReward, SortOrder)
ON t.Code = s.Code
WHEN MATCHED THEN
  UPDATE SET Title = s.Title, Description = s.Description, Emoji = s.Emoji,
             XpReward = s.XpReward, SortOrder = s.SortOrder
WHEN NOT MATCHED THEN
  INSERT (Code, Title, Description, Emoji, XpReward, SortOrder)
  VALUES (s.Code, s.Title, s.Description, s.Emoji, s.XpReward, s.SortOrder);
GO

PRINT N'Справочник достижений обновлён.';
GO
