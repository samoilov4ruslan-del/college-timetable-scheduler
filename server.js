const express = require("express");
const fs = require("node:fs/promises");
const path = require("node:path");
const { validateData, validateSchedule } = require("./scripts/scheduler");
const app = express();
const dataPath = path.join(__dirname, "data", "data.json");
const port = Number(process.env.PORT) || 3000;
let writes = Promise.resolve();

app.use(express.json({ limit: "2mb" }));
for (const folder of ["pages", "scripts", "styles", "assets"]) {
    app.use("/" + folder, express.static(path.join(__dirname, folder)));
}
app.get("/", (_req, res) => res.redirect("/pages/index.html"));
app.get("/data.json", async (_req, res, next) => {
    try { res.type("json").send(await fs.readFile(dataPath, "utf8")); }
    catch (err) { next(err); }
});
app.post("/save", (req, res, next) => {
    const data = req.body;
    const errors = validateData(data);
    if (!errors.length) errors.push(...validateSchedule(data, data.schedule || []));
    if (errors.length) return res.status(400).json({ success: false, errors });
    const content = JSON.stringify(data, null, 2) + "\n";
    const operation = writes.then(async () => {
        const previous = await fs.readFile(dataPath, "utf8");
        await fs.writeFile(path.join(__dirname, "data", "data.previous.json"), previous);
        const temp = dataPath + ".tmp";
        await fs.writeFile(temp, content, "utf8");
        await fs.rename(temp, dataPath);
    });
    writes = operation.catch(() => {});
    operation.then(() => res.json({ success: true }), next);
});
app.use((err, _req, res, _next) => {
    console.error(err.message);
    res.status(500).json({ success: false, errors: ["Не удалось обработать данные"] });
});
if (require.main === module) app.listen(port, () => console.log("Расписание: http://localhost:" + port));
module.exports = app;

