"use client";

import { HealthResponseSchema } from "@smart-education/contracts";
import { useEffect, useState } from "react";

import { StudentProfileForm } from "./student-profile-form";

type ApiState = "checking" | "online" | "offline";

export default function Home() {
  const [apiState, setApiState] = useState<ApiState>("checking");

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

    fetch(`${apiUrl}/health`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Health check returned ${response.status}`);
        }

        HealthResponseSchema.parse(await response.json());
        setApiState("online");
      })
      .catch(() => setApiState("offline"));
  }, []);

  return (
    <main>
      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow">AI • ADAPTIVE LEARNING • WELLNESS</p>
        <h1 id="page-title">Smart Education Agent</h1>
        <p className="lede">
          Nền tảng lập kế hoạch, luyện tập và phản hồi thích ứng dành cho học sinh lớp 12.
        </p>
        <div className="status" role="status" aria-live="polite">
          <span className={`status-dot status-dot--${apiState}`} aria-hidden="true" />
          API:{" "}
          {apiState === "checking"
            ? "đang kiểm tra"
            : apiState === "online"
              ? "sẵn sàng"
              : "mất kết nối"}
        </div>
      </section>
      <StudentProfileForm />
    </main>
  );
}
