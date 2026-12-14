import styles from "./optical-iris.module.css";

export function OpticalIris() {
  return <div className={styles.lens} aria-hidden="true">
    <div className={styles.rotor} />
    <div className={styles.glass} />
  </div>;
}
