(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.Scheduler = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница"];
    const times = ["08:00-09:20", "09:30-10:50", "11:00-12:20", "12:30-13:50", "14:00-15:20", "15:30-16:50"];
    const pairHours = 2;
    const groupLimit = 3;
    const teacherLimit = 6;
    const key = (...parts) => JSON.stringify(parts);

    function validateData(data) {
        const errors = [];
        for (const type of ["teachers", "subjects", "classrooms", "groups"]) {
            if (!Array.isArray(data?.[type])) errors.push("Отсутствует раздел " + type);
        }
        if (errors.length) return errors;
        for (const [type, field] of [["teachers", "name"], ["subjects", "name"], ["classrooms", "number"], ["groups", "name"]]) {
            const seen = new Set();
            for (const item of data[type]) {
                const value = item?.[field];
                if (typeof value !== "string" || !value.trim() || value !== value.trim() || seen.has(value)) {
                    errors.push("Пустое или повторяющееся значение в " + type);
                }
                seen.add(value);
            }
        }
        for (const s of data.subjects) {
            const n = Number(s.hours_per_week);
            if (!Number.isInteger(n) || n < 0 || n % pairHours !== 0) errors.push("Часы должны быть неотрицательным чётным числом: " + s.name);
        }
        for (const t of data.teachers) {
            if (!Array.isArray(t.subjects) || t.subjects.some(s => typeof s !== "string" || !s.trim())) errors.push("Проверьте предметы: " + t.name);
            if (!Array.isArray(t.available_times) || t.available_times.some(t => !times.includes(t))) errors.push("Проверьте время: " + t.name);
        }
        for (const [items, field] of [[data.classrooms, "capacity"], [data.groups, "students_count"]]) {
            for (const item of items) if (!Number.isInteger(Number(item[field])) || Number(item[field]) <= 0) errors.push("Некорректное количество: " + (item.name || item.number));
        }
        return errors;
    }

    function validateSchedule(data, schedule, requireComplete = false) {
        const errors = validateData(data);
        if (errors.length) return errors;
        if (!Array.isArray(schedule)) return ["Расписание должно быть списком"];
        const groups = new Map(data.groups.map(g => [g.name, g]));
        const teachers = new Map(data.teachers.map(t => [t.name, t]));
        const rooms = new Map(data.classrooms.map(r => [r.number, r]));
        const subjects = new Map(data.subjects.map(s => [s.name, s]));
        const occupied = new Set(), counts = new Map();
        const increment = k => { const n = (counts.get(k) || 0) + 1; counts.set(k, n); return n; };
        for (const e of schedule) {
            if (!e || !days.includes(e.day) || !times.includes(e.time) || !groups.has(e.group) ||
                !teachers.has(e.teacher) || !rooms.has(e.classroom) || !subjects.has(e.subject)) {
                errors.push("Неизвестный день, время или участник занятия");
                continue;
            }
            if (!teachers.get(e.teacher).subjects.includes(e.subject) || !teachers.get(e.teacher).available_times.includes(e.time))
                errors.push("Преподаватель недоступен для занятия: " + e.teacher);
            if (Number(rooms.get(e.classroom).capacity) < Number(groups.get(e.group).students_count))
                errors.push("Недостаточно мест: " + e.classroom);
            for (const [type, value] of [["группа", e.group], ["преподаватель", e.teacher], ["аудитория", e.classroom]]) {
                const k = key(type, value, e.day, e.time);
                if (occupied.has(k)) errors.push("Пересечение: " + value + ", " + e.day + " " + e.time);
                occupied.add(k);
            }
            if (increment(key("gd", e.group, e.day)) > groupLimit) errors.push("Превышен дневной предел группы: " + e.group);
            if (increment(key("td", e.teacher, e.day)) > teacherLimit) errors.push("Превышен дневной предел преподавателя: " + e.teacher);
            if (increment(key("gs", e.group, e.subject)) * pairHours > Number(subjects.get(e.subject).hours_per_week))
                errors.push("Превышены часы: " + e.group + ", " + e.subject);
        }
        if (requireComplete) for (const g of data.groups) for (const s of data.subjects)
            if ((counts.get(key("gs", g.name, s.name)) || 0) * pairHours !== Number(s.hours_per_week))
                errors.push("Не распределены часы: " + g.name + ", " + s.name);
        return errors;
    }

    function generate(data) {
        const errors = validateData(data);
        if (errors.length) throw new Error(errors.join("\n"));
        const tasks = [];
        for (const g of data.groups) for (const s of data.subjects) {
            const remaining = Number(s.hours_per_week) / pairHours;
            if (remaining) tasks.push({ group: g, subject: s.name, remaining,
                teachers: data.teachers.filter(t => t.subjects.includes(s.name)),
                rooms: data.classrooms.filter(r => Number(r.capacity) >= Number(g.students_count))
                    .sort((a, b) => Number(a.capacity) - Number(b.capacity)) });
        }
        for (const g of data.groups) if (tasks.filter(t => t.group === g).reduce((n, t) => n + t.remaining, 0) > days.length * groupLimit)
            throw new Error("Слишком много часов для группы " + g.name);
        const occupied = new Set(), daily = new Map(), subjectDay = new Map(), schedule = [];
        let visited = 0;
        function candidates(task) {
            const result = [];
            for (const day of days) {
                if ((daily.get(key("g", task.group.name, day)) || 0) >= groupLimit) continue;
                for (const time of times) {
                    if (occupied.has(key("g", task.group.name, day, time))) continue;
                    for (const t of task.teachers) {
                        if (!t.available_times.includes(time) || occupied.has(key("t", t.name, day, time)) ||
                            (daily.get(key("t", t.name, day)) || 0) >= teacherLimit) continue;
                        const room = task.rooms.find(r => !occupied.has(key("r", r.number, day, time)));
                        if (!room) continue;
                        const score = (daily.get(key("g", task.group.name, day)) || 0) * 10 +
                            (subjectDay.get(key(task.group.name, task.subject, day)) || 0) * 8 +
                            (daily.get(key("t", t.name, day)) || 0);
                        result.push({ day, time, teacher: t.name, classroom: room.number, score });
                    }
                }
            }
            return result.sort((a, b) => a.score - b.score);
        }
        function change(map, k, delta) { const n = (map.get(k) || 0) + delta; if (n) map.set(k, n); else map.delete(k); }
        function place(task, c, add) {
            for (const k of [key("g", task.group.name, c.day, c.time), key("t", c.teacher, c.day, c.time), key("r", c.classroom, c.day, c.time)])
                if (add) occupied.add(k); else occupied.delete(k);
            for (const k of [key("g", task.group.name, c.day), key("t", c.teacher, c.day)]) change(daily, k, add ? 1 : -1);
            change(subjectDay, key(task.group.name, task.subject, c.day), add ? 1 : -1);
            task.remaining += add ? -1 : 1;
        }
        function search() {
            if (++visited > 50000) return false;
            if (tasks.every(t => !t.remaining)) return true;
            let best, options, rank = Infinity;
            for (const task of tasks) if (task.remaining) {
                const list = candidates(task);
                if (!list.length) return false;
                const priority = list.length / task.remaining;
                if (priority < rank) { best = task; options = list; rank = priority; }
            }
            if (!best) return true;
            for (const c of options) {
                place(best, c, true);
                schedule.push({ day: c.day, time: c.time, group: best.group.name, subject: best.subject, teacher: c.teacher, classroom: c.classroom });
                if (search()) return true;
                schedule.pop();
                place(best, c, false);
                if (visited > 50000) break;
            }
            return false;
        }
        if (!search()) throw new Error("Не удалось распределить все занятия. Проверьте часы, доступность и вместимость аудиторий.");
        return schedule.sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day) || times.indexOf(a.time) - times.indexOf(b.time) || a.group.localeCompare(b.group, "ru"));
    }
    return { days, times, pairHours, groupLimit, teacherLimit, validateData, validateSchedule, generate };
});
