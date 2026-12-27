import { answer } from "../../lib/github-app.js";

export const POST = (request) => answer(request, "revoke");
export const OPTIONS = POST;
