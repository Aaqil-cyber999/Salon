import { useState } from "react";
import { BookingSteps } from "./home/BookingSteps";
import { HeroSection } from "./home/HeroSection";
import { HomeFooter } from "./home/HomeFooter";
import { HomeHeader } from "./home/HomeHeader";
import { ShopDirectory } from "./home/ShopDirectory";

export default function HomePage() {
  const [search, setSearch] = useState("");

  return (
    <div className="flex min-h-screen flex-col">
      <HomeHeader />
      <main className="flex-1">
        <HeroSection search={search} onSearch={setSearch} />
        <BookingSteps />
        <ShopDirectory search={search} />
      </main>
      <HomeFooter />
    </div>
  );
}
