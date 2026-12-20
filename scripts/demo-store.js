(function () {
    const dataUrl = new URL("../data/data.json", document.currentScript.src).href;
    const key = "college-timetable-demo:" + dataUrl;
    window.DemoStore = {
        async loadResponse() {
            const saved = localStorage.getItem(key);
            return saved ? new Response(saved, { headers: { "Content-Type": "application/json" } }) : fetch(dataUrl);
        },
        async saveResponse(_url, options) {
            try {
                JSON.parse(options.body);
                localStorage.setItem(key, options.body);
                return new Response(JSON.stringify({ success: true }), { status: 200 });
            } catch {
                return new Response(JSON.stringify({ success: false, errors: ["Не удалось сохранить данные в браузере"] }), { status: 500 });
            }
        }
    };
})();

