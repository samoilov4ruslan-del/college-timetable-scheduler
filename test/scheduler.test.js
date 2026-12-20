const test = require("node:test");
const assert = require("node:assert/strict");
const scheduler = require("../scripts/scheduler");
const sample = require("../data/data.json");

test("Демонстрационные данные дают полное расписание без пересечений", () => {
    const schedule = scheduler.generate(sample);
    assert.equal(schedule.length, 45);
    assert.deepEqual(scheduler.validateSchedule(sample, schedule, true), []);
    assert.deepEqual(scheduler.generate(sample), schedule);
});
test("Обнаруживаются пересечения и превышение часов", () => {
    const schedule = scheduler.generate(sample);
    const errors = scheduler.validateSchedule(sample, [...schedule, schedule[0]], true);
    assert.ok(errors.some(e => e.includes("Пересечение")));
    assert.ok(errors.some(e => e.includes("Превышены часы")));
});
test("Проверяется доступность и вместимость", () => {
    const data = structuredClone(sample);
    const schedule = scheduler.generate(data);
    const entry = schedule[0];
    data.teachers.find(t => t.name === entry.teacher).available_times = [];
    data.classrooms.find(r => r.number === entry.classroom).capacity = 1;
    const errors = scheduler.validateSchedule(data, schedule);
    assert.ok(errors.some(e => e.includes("недоступен")));
    assert.ok(errors.some(e => e.includes("Недостаточно мест")));
});
test("Невыполнимые требования дают понятную ошибку", () => {
    const data = structuredClone(sample);
    data.subjects[0].hours_per_week = 100;
    assert.throws(() => scheduler.generate(data), /Слишком много часов/);
});
test("Нечётные часы отклоняются", () => {
    const data = structuredClone(sample);
    data.subjects[0].hours_per_week = 3;
    assert.ok(scheduler.validateData(data).length);
});

