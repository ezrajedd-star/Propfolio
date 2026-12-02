import { Body, Container, Head, Hr, Html, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

export const BRAND = "#1E5B3F";

export function EmailLayout({
  preview,
  companyName,
  children,
}: {
  preview: string;
  companyName: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: "#F5F3EC",
          fontFamily: "IBM Plex Sans, Segoe UI, Arial, sans-serif",
          margin: 0,
        }}
      >
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "24px 16px" }}>
          <Text style={{ fontSize: 18, fontWeight: 700, color: BRAND, margin: "0 0 16px" }}>
            {companyName} · Propfolio
          </Text>
          <Section
            style={{
              backgroundColor: "#ffffff",
              borderRadius: 12,
              padding: "24px",
              border: "1px solid #E2DED3",
            }}
          >
            {children}
          </Section>
          <Hr style={{ borderColor: "#E2DED3", margin: "24px 0 12px" }} />
          <Text style={{ fontSize: 13, color: "#5C655F", margin: 0 }}>
            This is an automatic message from Propfolio. Please don&apos;t reply to it.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const textStyle = { fontSize: 16, lineHeight: "24px", color: "#18221E", margin: "0 0 16px" };

export const buttonStyle = {
  backgroundColor: BRAND,
  color: "#ffffff",
  borderRadius: 8,
  padding: "12px 20px",
  fontSize: 16,
  fontWeight: 600,
  textDecoration: "none",
  display: "inline-block",
};
