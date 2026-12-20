const $ = id => document.getElementById(id);
const sections = [
    ["teachers", "Преподаватели", [["name", "Имя"], ["subjects", "Предметы через запятую", "list"], ["available_times", "Доступное время через запятую", "list"]]],
    ["subjects", "Предметы", [["name", "Название"], ["hours_per_week", "Академических часов в неделю", "number"]]],
    ["classrooms", "Аудитории", [["number", "Номер"], ["capacity", "Вместимость", "number"]]],
    ["groups", "Группы", [["name", "Название"], ["students_count", "Студентов", "number"]]]
];
let data, original, dirty = false;
function status(message, error = false) {
    $("status").textContent = message;
    $("status").classList.toggle("error", error);
}
function render() {
    $("sections").replaceChildren();
    for (const [type, title, fields] of sections) {
        const section = document.createElement("section");
        const h = document.createElement("h2");
        h.textContent = title;
        section.append(h);
        const wrap = document.createElement("div");
        wrap.className = "table-wrap";
        const table = document.createElement("table");
        const header = table.createTHead().insertRow();
        for (const label of [...fields.map(f => f[1]), "Действие"]) {
            const th = document.createElement("th");
            th.textContent = label;
            header.append(th);
        }
        const body = table.createTBody();
        for (const item of data[type]) {
            const row = body.insertRow();
            for (const [field, , kind] of fields) {
                const input = document.createElement("input");
                input.type = kind === "number" ? "number" : "text";
                if (kind === "number") input.min = "0";
                input.value = Array.isArray(item[field]) ? item[field].join(", ") : item[field] ?? "";
                input.setAttribute("aria-label", fields.find(f => f[0] === field)[1]);
                input.oninput = () => {
                    item[field] = kind === "list" ? input.value.split(",").map(s => s.trim()).filter(Boolean) :
                        kind === "number" ? Number(input.value) : input.value.trim();
                    dirty = true;
                };
                row.insertCell().append(input);
            }
            const remove = document.createElement("button");
            remove.textContent = "Удалить";
            remove.onclick = () => {
                if (!confirm("Удалить запись?")) return;
                data[type].splice(data[type].indexOf(item), 1);
                dirty = true;
                render();
            };
            row.insertCell().append(remove);
        }
        wrap.append(table);
        section.append(wrap);
        const add = document.createElement("button");
        add.textContent = "Добавить";
        add.onclick = () => {
            const id = Math.max(0, ...data[type].map(x => Number(x.id) || 0)) + 1;
            const item = { id };
            for (const [field, , kind] of fields) item[field] = kind === "list" ? [] : kind === "number" ? 0 : "";
            data[type].push(item);
            dirty = true;
            render();
        };
        section.append(add);
        $("sections").append(section);
    }
}
function updateReferences() {
    const result = structuredClone(data);
    for (const [type, field, reference] of [["teachers", "name", "teacher"], ["subjects", "name", "subject"], ["classrooms", "number", "classroom"], ["groups", "name", "group"]]) {
        for (const before of original[type]) {
            const after = result[type].find(x => x.id === before.id);
            if (!after || before[field] === after[field]) continue;
            for (const e of result.schedule || []) if (e[reference] === before[field]) e[reference] = after[field];
            if (type === "subjects") for (const t of result.teachers)
                t.subjects = t.subjects.map(s => s === before[field] ? after[field] : s);
        }
    }
    return result;
}
document.addEventListener("DOMContentLoaded", async () => {
    try {
        const res = await DemoStore.loadResponse();
        if (!res.ok) throw new Error("Не удалось загрузить данные");
        data = await res.json();
        original = structuredClone(data);
        render();
        status("Время преподавателя задаётся интервалами из расписания. Доступность действует на все дни.");
    } catch (err) { status(err.message, true); $("saveData").disabled = true; return; }
    $("saveData").onclick = async () => {
        const result = updateReferences();
        const errors = Scheduler.validateData(result);
        if (errors.length) return status(errors.join("\n"), true);
        if (result.schedule?.length && Scheduler.validateSchedule(result, result.schedule, true).length) {
            if (!confirm("Изменения несовместимы с сохранённым расписанием. Очистить расписание и сохранить справочники?")) return;
            result.schedule = [];
        }
        try {
            const res = await DemoStore.saveResponse( { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result) });
            const answer = await res.json();
            if (!res.ok || !answer.success) throw new Error((answer.errors || ["Ошибка сохранения"]).join("\n"));
            data = result;
            original = structuredClone(result);
            dirty = false;
            render();
            status("Изменения сохранены.");
        } catch (err) { status(err.message, true); }
    };
    window.addEventListener("beforeunload", event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } });
});

