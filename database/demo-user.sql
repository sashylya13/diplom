USE TrainingDiary;
GO

/* Тестовый аккаунт: логин 1234, пароль 1234 */
IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE Login = N'1234')
BEGIN
  INSERT INTO dbo.Users (Login, Password, Nickname, Email, Phone, BirthDate)
  VALUES (N'1234', N'1234', N'Тестовый', N'test@mail.ru', N'+79001234567', '2000-01-15');
  PRINT N'Создан пользователь: логин 1234, пароль 1234';
END
ELSE
BEGIN
  UPDATE dbo.Users SET Password = N'1234' WHERE Login = N'1234';
  PRINT N'Пароль для логина 1234 обновлён на 1234 (без хеша)';
END
GO
