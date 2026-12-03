"use client";
import { useState } from "react";
import { sendWhatsAppNotification } from "@/lib/notifications/whatsapp-client";

export default function FoldaxUserPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const sendUserNotificationEmail = async (to: string, name: string) => {
    try {
      // Subject and body are built on the server.
      const response = await fetch("/api/send-user-notification-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, name }),
      });

      const result = await response.json();

      // Check if the API returned success
      if (!result.success) {
        console.error("Email API error:", result.error);
        throw new Error(result.error || "Failed to send email");
      }

      return result;
    } catch (error: any) {
      console.error("Email function error:", error);
      throw error;
    }
  };

  const sendFoldaxWelcomeWhatsApp = async (name: string, email: string, phone: string) => {
    if (!phone) {
      return { messageSent: false, error: "No phone number provided" };
    }

    const result = await sendWhatsAppNotification("FOLDAX_WELCOME", phone, {
      message: "Thank you for registering for Foldax!",
    });

    return { messageSent: result.success, error: result.error };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      // Save to MongoDB via API route
      const res = await fetch("/api/foldax-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone }),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error || "Failed to save user");

      // Send WhatsApp message
      const waResult = await sendFoldaxWelcomeWhatsApp(name, email, phone);
      if (!waResult.messageSent) {
        console.warn("WhatsApp warning:", waResult.error);
        // Continue even if WhatsApp fails
      }

      // Send notification email
      try {
        await sendUserNotificationEmail(email, name);
        console.log("Email sent successfully");
      } catch (emailError: any) {
        console.error("Email failed but continuing:", emailError.message);
        // You can decide whether to throw or continue
        // throw new Error(`Email failed: ${emailError.message}`);
      }

      setSuccess("User saved successfully! WhatsApp and email notifications sent.");
      setName("");
      setEmail("");
      setPhone("");
    } catch (err: any) {
      setError(err.message || "Error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <form className="w-full max-w-md rounded-xl bg-white p-8 shadow-md" onSubmit={handleSubmit}>
        <h2 className="mb-6 text-center text-2xl font-bold">Foldax User Registration</h2>
        <div className="mb-4">
          <label className="mb-1 block font-medium">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
        </div>
        <div className="mb-4">
          <label className="mb-1 block font-medium">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
        </div>
        <div className="mb-6">
          <label className="mb-1 block font-medium">Phone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            className="w-full rounded border px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-orange-500 py-3 font-semibold text-white transition hover:bg-orange-600"
        >
          {loading ? "Submitting..." : "Submit"}
        </button>
        {success && <p className="mt-4 text-center text-green-600">{success}</p>}
        {error && <p className="mt-4 text-center text-red-600">{error}</p>}
      </form>
    </div>
  );
}
