const $ = id => document.getElementById(id);
let data, schedule = [], editing = false, dirty = false;
const labels = ["day", "time", "group", "subject", "teacher", "classroom"];
function status(message, error = false) {
    $("status").textContent = message;
    $("status").classList.toggle("error", error);
}
async function saveData(value) {
    const response = await DemoStore.saveResponse( { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error((result.errors || ["Ошибка сохранения"]).join("\n"));
}
function render() {
    const body = document.querySelector("#schedule tbody");
    body.replaceChildren();
    const filter = $("groupFilter").value;
    for (const entry of schedule) {
        if (filter && entry.group !== filter) continue;
        const row = body.insertRow();
        for (const field of labels) row.insertCell().textContent = entry[field];
        if (editing) {
            const cell = row.insertCell();
            const button = document.createElement("button");
            button.textContent = "Изменить";
            button.onclick = () => editEntry(entry);
            cell.append(button);
        }
    }
    $("actionHead").hidden = !editing;
    $("saveBtn").disabled = !dirty;
    $("editBtn").textContent = editing ? "Завершить редактирование" : "Редактировать";
    $("generateBtn").disabled = editing;
}
function editEntry(entry) {
    const dialog = document.createElement("dialog");
    const form = document.createElement("form");
    const title = document.createElement("h2");
    title.textContent = "Изменить занятие";
    form.append(title);
    const fields = [
        ["day", "День", Scheduler.days], ["time", "Время", Scheduler.times],
        ["group", "Группа", data.groups.map(x => x.name)],
        ["subject", "Предмет", data.subjects.map(x => x.name)],
        ["teacher", "Преподаватель", data.teachers.map(x => x.name)],
        ["classroom", "Аудитория", data.classrooms.map(x => x.number)]
    ];
    const selects = {};
    for (const [field, label, values] of fields) {
        const wrapper = document.createElement("label");
        wrapper.textContent = label;
        const select = document.createElement("select");
        for (const value of values) select.add(new Option(value, value));
        select.value = entry[field];
        wrapper.append(select);
        form.append(wrapper);
        selects[field] = select;
    }
    const apply = document.createElement("button");
    apply.textContent = "Применить";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Отмена";
    cancel.onclick = () => dialog.close();
    form.append(apply, cancel);
    form.onsubmit = event => {
        event.preventDefault();
        for (const field of labels) entry[field] = selects[field].value;
        dirty = true;
        dialog.close();
        render();
        status("Изменения внесены. Проверьте и сохраните расписание.");
    };
    dialog.append(form);
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
}
function excelExport() {
    if (!schedule.length) return status("Расписание пусто.", true);
    const groups = data.groups.map(g => g.name);
    const escape = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const row = (values, header = false) => "<Row>" + values.map(v => '<Cell' + (header ? ' ss:StyleID="Header"' : '') + '><Data ss:Type="String">' + escape(v) + "</Data></Cell>").join("") + "</Row>";
    let rows = row(["День", "Время", ...groups], true);
    for (const day of Scheduler.days) for (const time of Scheduler.times) {
        const values = groups.map(group => {
            const e = schedule.find(e => e.day === day && e.time === time && e.group === group);
            return e ? e.subject + " — " + e.teacher + ", ауд. " + e.classroom : "";
        });
        if (values.some(Boolean)) rows += row([day, time, ...values]);
    }
    const xml = '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
        '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
        '<Styles><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#DCE8F5" ss:Pattern="Solid"/></Style></Styles>' +
        '<Worksheet ss:Name="Расписание"><Table><Column ss:Width="110"/><Column ss:Width="95"/>' +
        groups.map(() => '<Column ss:Width="220"/>').join("") + rows + '</Table></Worksheet></Workbook>';
    const url = URL.createObjectURL(new Blob(["\ufeff", xml], { type: "application/vnd.ms-excel" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Расписание.xls";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener("DOMContentLoaded", async () => {
    const theme = localStorage.getItem("theme");
    document.body.classList.toggle("dark-theme", theme === "dark");
    $("theme-toggle").onclick = () => {
        const dark = document.body.classList.toggle("dark-theme");
        localStorage.setItem("theme", dark ? "dark" : "light");
    };
    try {
        const response = await DemoStore.loadResponse();
        if (!response.ok) throw new Error("Не удалось загрузить данные");
        data = await response.json();
        schedule = Array.isArray(data.schedule) ? structuredClone(data.schedule) : [];
        for (const g of data.groups) $("groupFilter").add(new Option(g.name, g.name));
        render();
        status(schedule.length ? "Расписание загружено." : "Создайте расписание кнопкой «Сгенерировать».");
    } catch (err) { status(err.message, true); $("generateBtn").disabled = true; return; }
    $("groupFilter").onchange = render;
    $("generateBtn").onclick = () => {
        if ((dirty || schedule.length) && !confirm("Заменить текущее расписание новым?")) return;
        try {
            schedule = Scheduler.generate(data);
            dirty = true;
            render();
            status("Занятий сформировано: " + schedule.length + ". Сохраните расписание.");
        } catch (err) { status(err.message, true); }
    };
    $("editBtn").onclick = () => { editing = !editing; render(); };
    $("saveBtn").onclick = async () => {
        const errors = Scheduler.validateSchedule(data, schedule, true);
        if (errors.length) return status(errors.join("\n"), true);
        try {
            await saveData({ ...data, schedule });
            data.schedule = structuredClone(schedule);
            dirty = false;
            editing = false;
            render();
            status("Расписание сохранено.");
        } catch (err) { status(err.message, true); }
    };
    $("exportBtn").onclick = excelExport;
    $("printBtn").onclick = () => window.print();
    window.addEventListener("beforeunload", event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } });
});

