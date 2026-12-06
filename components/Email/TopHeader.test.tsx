import { render, screen } from "@testing-library/react";
import TopHeader from "./TopHeader";

test("keeps the email heading without rendering a duplicate send action", () => {
  render(<TopHeader />);

  expect(screen.getByRole("heading", { name: "Email Templates & Reminders" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /email send/i })).not.toBeInTheDocument();
});

test("offers Compose email on the overview, which links to the composer", () => {
  render(<TopHeader showCompose />);

  expect(screen.getByRole("link", { name: "Compose email" })).toHaveAttribute("href", "/email/send-email");
});
