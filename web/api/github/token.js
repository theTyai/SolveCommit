import { answer } from "../../lib/github-app.js";

export const POST = (request) => answer(request, "token");
export const OPTIONS = POST;
