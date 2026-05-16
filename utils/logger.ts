type LogLevel = "info" | "warn" | "error" | "success";
type Meta = Record<string, unknown>;

const icons: Record<LogLevel, string> = {
	info: "→",
	warn: "⚠",
	error: "✗",
	success: "✓",
};

function fmt(level: LogLevel, msg: string, meta?: Meta): string {
	const ts = new Date().toISOString();
	const extras =
		meta && Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
	return `[${ts}] ${icons[level]} ${msg}${extras}`;
}

export const logger = {
	info: (msg: string, meta?: Meta) => console.log(fmt("info", msg, meta)),
	warn: (msg: string, meta?: Meta) => console.warn(fmt("warn", msg, meta)),
	error: (msg: string, meta?: Meta) => console.error(fmt("error", msg, meta)),
	success: (msg: string, meta?: Meta) => console.log(fmt("success", msg, meta)),
};
