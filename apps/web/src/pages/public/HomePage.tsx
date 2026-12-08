import { CallToAction } from "./home/CallToAction";
import { FeatureGrid } from "./home/FeatureGrid";
import { HeroSection } from "./home/HeroSection";
import { HomeFooter } from "./home/HomeFooter";
import { HomeHeader } from "./home/HomeHeader";
import { HowItWorks } from "./home/HowItWorks";
import { ShopDirectory } from "./home/ShopDirectory";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <HomeHeader />
      <main>
        <HeroSection />
        <ShopDirectory />
        <FeatureGrid />
        <HowItWorks />
        <CallToAction />
      </main>
      <HomeFooter />
    </div>
  );
}
