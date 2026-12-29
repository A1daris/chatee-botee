import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// React Testing Library does this itself only when test functions are global.
afterEach(cleanup);
