import mongoose from "mongoose";

let connecting: Promise<typeof mongoose> | null = null;

export async function connectDb(uri: string): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (!connecting) {
    connecting = mongoose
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
