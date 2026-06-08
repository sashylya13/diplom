/** @typedef {{ title: string, exercises: { name: string, sets: number, reps: number, weight: number }[] }} WorkoutTemplate */

/** @type {WorkoutTemplate[]} */
export const WORKOUT_TEMPLATES = [
  {
    title: "Грудь + трицепс",
    exercises: [
      { name: "Жим лёжа", sets: 4, reps: 8, weight: 60 },
      { name: "Жим гантелей", sets: 3, reps: 10, weight: 22 },
      { name: "Разводка", sets: 3, reps: 12, weight: 14 },
      { name: "Французский жим", sets: 3, reps: 12, weight: 25 },
    ],
  },
  {
    title: "Спина + бицепс",
    exercises: [
      { name: "Подтягивания", sets: 4, reps: 8, weight: 0 },
      { name: "Тяга штанги", sets: 4, reps: 8, weight: 70 },
      { name: "Тяга блока", sets: 3, reps: 12, weight: 50 },
      { name: "Подъём штанги", sets: 3, reps: 10, weight: 30 },
    ],
  },
  {
    title: "Ноги",
    exercises: [
      { name: "Приседания", sets: 4, reps: 8, weight: 80 },
      { name: "Жим ногами", sets: 4, reps: 10, weight: 120 },
      { name: "Выпады", sets: 3, reps: 12, weight: 20 },
      { name: "Подъём на икры", sets: 4, reps: 15, weight: 60 },
    ],
  },
  {
    title: "Плечи",
    exercises: [
      { name: "Жим стоя", sets: 4, reps: 8, weight: 40 },
      { name: "Махи в стороны", sets: 3, reps: 12, weight: 10 },
      { name: "Махи назад", sets: 3, reps: 15, weight: 8 },
    ],
  },
  {
    title: "Кардио",
    exercises: [
      { name: "Бег", sets: 1, reps: 20, weight: 0 },
      { name: "Велотренажёр", sets: 1, reps: 15, weight: 0 },
      { name: "Скакалка", sets: 3, reps: 2, weight: 0 },
    ],
  },
];
