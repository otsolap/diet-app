import Link from "next/link";
import { Button } from "@/src/components/button/button";
import styles from "@/app/foods/foods.module.css";

export function SaveIngredient({
  foodId,
  saved,
  signedIn,
}: {
  foodId: number;
  saved: boolean;
  signedIn: boolean;
}) {
  if (!signedIn) {
    return (
      <div className={styles.saveBar}>
        <Button className={styles.save} type="button" disabled>
          Save
        </Button>
        <p className={styles.hint}>
          <Link href="/login">Sign in</Link> to save.
        </p>
      </div>
    );
  }

  const control = saved ? (
    <button className={styles.savedButton} type="button" disabled>
      Saved
    </button>
  ) : (
    <form className={styles.saveForm} method="post" action="/api/ingredients">
      <input type="hidden" name="foodId" value={foodId} />
      <Button className={styles.save}>Save</Button>
    </form>
  );

  return <div className={styles.saveBar}>{control}</div>;
}
