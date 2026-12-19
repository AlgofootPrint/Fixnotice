import { CaseApp } from "@/components/CaseApp";
import { Chrome, Footer } from "@/components/Chrome";

export default function Home() {
  return (
    <>
      <Chrome current="case" />
      <main id="main">
        <CaseApp />
      </main>
      <Footer />
    </>
  );
}
