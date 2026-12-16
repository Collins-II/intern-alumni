import Link from "next/link";

export function Brand() {
  return <Link className="brand" href="/" aria-label="InternAlumni home"><span className="brand-mark" aria-hidden="true">i<span>.</span></span><span>internAlumni<small>THE ALUMNI NETWORK</small></span></Link>;
}
