"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signInSchema = exports.signUpSchema = void 0;
const zod_1 = require("zod");
exports.signUpSchema = zod_1.z
    .object({
    name: zod_1.z.string().trim().min(1, "Name is required").max(120),
    email: zod_1.z.string().trim().email("Enter a valid email"),
    password: zod_1.z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(128),
    confirmPassword: zod_1.z.string(),
})
    .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
});
exports.signInSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email("Enter a valid email"),
    password: zod_1.z.string().min(1, "Password is required"),
});
