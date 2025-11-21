// models/Invite.js
import mongoose from "mongoose";

const inviteSchema = new mongoose.Schema({
  userId: String,
  inviteCode: String,
  uses: { type: Number, default: 0 },
});

export default mongoose.model("Invite", inviteSchema);
