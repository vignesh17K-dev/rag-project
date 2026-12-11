"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDb = connectDb;
const mongoose_1 = __importDefault(require("mongoose"));
let connecting = null;
async function connectDb(uri) {
    if (mongoose_1.default.connection.readyState === 1) {
        return mongoose_1.default;
    }
    if (!connecting) {
        connecting = mongoose_1.default
            .connect(uri)
            .then((conn) => {
            console.log("Connected to MongoDB");
            return conn;
        })
            .finally(() => {
            connecting = null;
        });
    }
    return connecting;
}
