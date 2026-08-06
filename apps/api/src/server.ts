import { buildApp } from "./app.js";

const app = buildApp({ logger: true });
const port = Number.parseInt(process.env.PORT ?? "3001", 10);

await app.listen({ host: "0.0.0.0", port });
