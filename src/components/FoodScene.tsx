"use client";

import { motion } from "framer-motion";

export function FoodScene() {
  return (
    <div className="mx-auto grid w-full max-w-[520px] gap-8">
      <figure>
        <motion.div
          className="mx-auto w-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 72, repeat: Infinity, ease: "linear" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/veg-thali.jpg"
            alt="RASOI MESS vegetarian thali"
            className="mx-auto block h-auto w-full rounded-full object-contain"
          />
        </motion.div>
        <figcaption className="mt-3 text-center text-[11px] uppercase tracking-[0.28em] text-amber-100/80">
          Veg thali
        </figcaption>
      </figure>

      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/nonveg-thali.png"
          alt="RASOI MESS non-vegetarian thali"
          className="mx-auto block h-auto w-full object-contain"
        />
        <figcaption className="mt-3 text-center text-[11px] uppercase tracking-[0.28em] text-amber-100/80">
          Non-veg thali
        </figcaption>
      </figure>
    </div>
  );
}
