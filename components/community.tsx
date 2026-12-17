import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BriefcaseBusiness, Check, MessageCircle, Plus, Search, Users } from "lucide-react";
import { comment, connect, createPost, deletePost, editPost, respondConnection } from "@/app/actions";
import type { Filter } from "mongodb";
import { blockedIds, excludedAuthors } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { directoryPage, escapeSearch } from "@/lib/marketplace";
import { onboardingProgress } from "@/lib/onboarding";
import { Avatar, avatarUrl, MemberDetails, PageTitle } from "./member-ui";
import { ReportForm } from "./alumni-ui";

export async function Feed({ member }: { member: Member }) {
  const db = await store();
  const excluded = await excludedAuthors(db, member._id);
  const visible = { authorId: { $nin: excluded }, hiddenByReport: { $exists: false } };
  const posts = await db.posts.find({ ...visible, deletingAt: { $exists: false } }).sort({ createdAt: -1 }).limit(50).toArray();
  const deletingPosts = await db.posts.find({ authorId: member._id, deletingAt: { $exists: true } }, { projection: { _id: 1 } }).toArray();
  const comments = await db.comments.find({ ...visible, postId: { $in: posts.map((p) => p._id) } }).sort({ createdAt: 1 }).toArray();
  const authors = await db.members.find({ _id: { $in: [...posts.map((p) => p.authorId), ...comments.map((c) => c.authorId)] } }).toArray();
  const suggestions = await db.members.find({ _id: { $nin: [...excluded, member._id] } }).sort({ createdAt: -1 }).limit(3).toArray();
  const [preferences, connection] = await Promise.all([
    db.mentoringProfiles.findOne({ memberId: member._id }, { projection: { goals: 1 } }),
    db.connections.findOne({ status: "accepted", $or: [{ from: member._id, to: { $nin: excluded } }, { to: member._id, from: { $nin: excluded } }] }, { projection: { _id: 1 } }),
  ]);
  const progress = onboardingProgress(member, preferences?.goals, !!connection);
  const steps = [
    { label: "Add a headline and introduction to your profile", href: "/?view=profile", done: progress.profile },
    { label: "Choose your career interests", href: "/?view=matching", done: progress.interests },
    { label: "Connect with an alumnus", href: "/?view=directory", done: progress.connection },
  ];
  return <>
    <div className="welcome"><div><div className="eyebrow light"><span className="eyebrow-dot" /> YOUR COMMUNITY, YOUR NEXT CHAPTER</div><h1>Welcome back, {member.name.split(" ")[0]} <span>✦</span></h1><p>Good things happen when we stay connected.</p><Link href="/?view=directory" className="welcome-link">Explore the community <ArrowRight size={16} /></Link></div><div className="welcome-art" aria-hidden="true"><div className="art-ring ring-one" /><div className="art-ring ring-two" /><span>✳</span><small>THE FUTURE IS<br />BETTER TOGETHER</small></div></div>
    {!steps.every((step) => step.done) && <section className="card onboarding" aria-labelledby="onboarding-title">
      <div className="rail-heading"><h2 id="onboarding-title">Make yourself at home</h2><span className="count">{steps.filter((step) => step.done).length} of {steps.length} completed</span></div>
      <p className="muted">A few steps to make the most of your alumni community.</p>
      <ul>{steps.map((step) => <li key={step.href}><span>{step.done ? "Completed" : "To do"}</span><Link className="text-link" href={step.href}>{step.label} <ArrowRight size={14} /></Link></li>)}</ul>
      <Link className="text-link" href="/?view=opportunities">Explore opportunities <ArrowRight size={14} /></Link>
    </section>}
    <div className="section-heading"><div><div className="eyebrow">THE LATEST</div><h2>Your community feed</h2><p>A little inspiration from the people around you.</p></div><span className="live-tag"><span /> COMMUNITY</span></div>
    <div className="feed-grid"><div className="feed-main">
      {deletingPosts.map((post) => <form key={post._id.toHexString()} action={deletePost} className="notice"><input type="hidden" name="postId" value={post._id.toHexString()} />A post is hidden while deletion is incomplete. <button className="button outline small">Retry deletion</button></form>)}
      <form className="composer card" action={createPost}><div className="composer-top"><Avatar name={member.name} photo={avatarUrl(member)} /><textarea name="content" maxLength={3000} placeholder="Share an update, idea, or little win..." aria-label="Write a post" /></div><div className="composer-media"><label>Add an image <span>(JPEG, PNG or WebP, up to 5 MB)</span><input type="file" name="image" accept="image/jpeg,image/png,image/webp" /></label><label>Image description <span>(required when adding an image)</span><input name="imageAlt" maxLength={200} placeholder="Describe the image" /></label></div><div className="composer-bottom"><span>Shared with the alumni community</span><button className="button primary small"><Plus size={16} /> Share post</button></div></form>
      <div className="feed-sort"><span>RECENT CONVERSATIONS</span><div /></div>
      {posts.length === 0 && <div className="card empty"><MessageCircle size={25} /><h3>Start the conversation</h3><p>No posts yet. Share an introduction or a recent win with the community.</p></div>}
      {posts.map((post) => {
        const author = authors.find((a) => a._id.equals(post.authorId));
        const replies = comments.filter((c) => c.postId.equals(post._id));
        return <article className="post card" key={post._id.toHexString()}><div className="post-author"><Avatar name={author?.name || "Alumni"} photo={avatarUrl(author)} /><div><strong>{author?.name || "Alumni member"}</strong><span>{author?.headline || "Alumni member"} · {post.createdAt.toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</span></div><span className="post-more">✳</span></div>{post.content && <p className="post-body">{post.content}</p>}{post.image && <Image className="post-image" src={`/api/images/post/${post._id.toHexString()}`} alt={post.imageAlt || "Image shared by an alumni member"} width={1000} height={700} unoptimized />}
          {member._id.equals(post.authorId) ? <><details className="feature-disclosure"><summary>Edit post</summary><form action={editPost} className="feature-form"><input type="hidden" name="postId" value={post._id.toHexString()} /><label>Post text<textarea name="content" maxLength={3000} defaultValue={post.content} /></label><button className="button outline small">Save changes</button></form></details><details className="feature-disclosure"><summary>Delete post</summary><form action={deletePost} className="feature-form"><input type="hidden" name="postId" value={post._id.toHexString()} /><p>Delete this post, its image, and its comments?</p><button className="button outline small">Delete post permanently</button></form></details></> : <ReportForm kind="post" target={post._id.toHexString()} />}
          <div className="post-meta"><MessageCircle size={15} /> {replies.length} {replies.length === 1 ? "comment" : "comments"}</div>
          {replies.map((reply) => { const writer = authors.find((a) => a._id.equals(reply.authorId)); return <div className="reply" key={reply._id.toHexString()}><Avatar name={writer?.name || "Alumni"} photo={avatarUrl(writer)} /><div><strong>{writer?.name || "Alumni member"}</strong><p>{reply.content}</p>{!member._id.equals(reply.authorId) && <ReportForm kind="comment" target={reply._id.toHexString()} />}</div></div>; })}
          <form action={comment} className="comment-form"><input type="hidden" name="postId" value={post._id.toHexString()} /><input name="content" maxLength={1000} required placeholder="Add to the conversation..." aria-label="Comment" /><button type="submit">Post</button></form>
        </article>;
      })}
    </div><aside className="right-rail">
      <div className="card rail-card"><div className="rail-heading"><div><div className="eyebrow">GROW TOGETHER</div><h3>People to know</h3></div><Users size={19} /></div><p>Meet more people in your alumni community.</p>{suggestions.length ? suggestions.map((person) => <div className="suggestion" key={person._id.toHexString()}><Avatar name={person.name} photo={avatarUrl(person)} /><div><MemberDetails member={person} /></div></div>) : <p className="muted">Your community is just getting started.</p>}<Link className="text-link" href="/?view=directory">Explore directory <ArrowRight size={15} /></Link></div>
      <div className="opportunity-promo"><div className="promo-icon"><BriefcaseBusiness size={20} /></div><span>YOUR NEXT MOVE</span><h3>Opportunity is<br />closer than you think.</h3><p>Explore roles shared by companies on InternBridge.</p><Link href="/?view=opportunities">Explore opportunities <ArrowRight size={15} /></Link><div className="promo-circle" /></div>
      <div className="rail-footnote">A little space for big possibilities.<br /><strong>Stay curious. Stay connected.</strong></div>
    </aside></div>
  </>;
}

export async function Directory({ member, query, page }: { member: Member; query: string; page: number }) {
  const db = await store();
  const search = escapeSearch(query);
  const blocked = await blockedIds(db, member._id);
  const filter: Filter<Member> = { _id: { $nin: [member._id, ...blocked] }, suspendedByReport: { $exists: false }, ...(search ? { $or: ["name", "headline", "university", "location"].map((field) => ({ [field]: { $regex: search, $options: "i" } })) } : {}) };
  const [total, connections] = await Promise.all([
    db.members.countDocuments(filter),
    db.connections.find({ $or: [{ from: member._id }, { to: member._id }] }).toArray(),
  ]);
  const pageSize = 24;
  const currentPage = directoryPage(page, total, pageSize);
  const people = await db.members.find(filter).sort({ createdAt: -1, _id: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).toArray();
  const pageLink = (nextPage: number) => `/?${new URLSearchParams({ view: "directory", q: query, page: String(nextPage) })}`;
  return <><PageTitle eyebrow="BETTER TOGETHER" title="Find your people." description="Discover alumni, reconnect with familiar faces, and make new connections." /><form className="search-bar card"><input type="hidden" name="view" value="directory" /><Search size={19} /><input name="q" defaultValue={query} placeholder="Search by name, university, role, or location" aria-label="Search alumni" /><button className="button primary small">Search</button></form><div className="list-heading"><h2>Meet the community</h2><span>{total} {total === 1 ? "member" : "members"}</span></div><div className="people-grid">{people.map((person) => { const connection = connections.find((c) => c.from.equals(person._id) || c.to.equals(person._id)); return <div className="card person-card" key={person._id.toHexString()}><div className="person-cover"><span>✳</span></div><Avatar name={person.name} photo={avatarUrl(person)} large /><div className="person-info"><Link className="member-link" href={`/?view=member&id=${person._id.toHexString()}`}><MemberDetails member={person} /></Link><p>{person.bio || "Here to connect with the alumni community."}</p>{connection ? <span className="status-pill">{connection.status === "accepted" ? "Connected" : connection.to.equals(member._id) ? "Request received" : "Request sent"}</span> : <form action={connect}><input type="hidden" name="memberId" value={person._id.toHexString()} /><details className="connection-note"><summary>Add a note (optional)</summary><label>Introduction, shared with this member<textarea name="note" maxLength={500} rows={3} /></label></details><button className="button outline"><Plus size={15} /> Connect</button></form>}</div></div>; })}</div>{!total && <div className="card empty"><Users size={25} /><h3>No members found</h3><p>Try a different search or invite others to join the community.</p></div>}<nav className="pagination" aria-label="Directory pages">{currentPage > 1 && <Link className="button outline" href={pageLink(currentPage - 1)}>Previous</Link>}{currentPage * pageSize < total && <Link className="button outline" href={pageLink(currentPage + 1)}>Next <ArrowRight size={15} /></Link>}</nav></>;
}

export async function NetworkPage({ member }: { member: Member }) {
  const db = await store();
  const excluded = await excludedAuthors(db, member._id);
  const connections = await db.connections.find({ $or: [{ from: member._id, to: { $nin: excluded } }, { to: member._id, from: { $nin: excluded } }] }).sort({ createdAt: -1 }).toArray();
  const people = await db.members.find({ _id: { $in: connections.flatMap((c) => [c.from, c.to]) } }).toArray();
  const requests = connections.filter((c) => c.status === "pending" && c.to.equals(member._id));
  const accepted = connections.filter((c) => c.status === "accepted");
  return <><PageTitle eyebrow="YOUR CIRCLE" title="Your network." description="Stay in touch with the people who make your journey richer." /><div className="network-grid"><section className="card network-card"><div className="rail-heading"><h2>Connection requests</h2><span className="count">{requests.length}</span></div>{!requests.length && <p className="muted">No pending requests right now.</p>}{requests.map((c) => { const person = people.find((p) => p._id.equals(c.from)); if (!person) return null; return <div className="network-row" key={c._id.toHexString()}><Avatar name={person.name} photo={avatarUrl(person)} /><div className="network-person"><MemberDetails member={person} />{c.note && <p className="connection-message">{c.note}</p>}</div><form action={respondConnection}><input type="hidden" name="connectionId" value={c._id.toHexString()} /><button name="response" value="accept" className="button primary small">Accept</button><button name="response" value="decline" className="button text-button">Decline</button></form></div>; })}</section><section className="card network-card"><div className="rail-heading"><h2>Your connections</h2><span className="count">{accepted.length}</span></div>{!accepted.length && <p className="muted">Your network starts with a hello. Explore the directory to connect.</p>}{accepted.map((c) => { const person = people.find((p) => p._id.equals(c.from.equals(member._id) ? c.to : c.from)); if (!person) return null; return <div className="network-row" key={c._id.toHexString()}><Avatar name={person.name} photo={avatarUrl(person)} /><div className="network-person"><MemberDetails member={person} /></div><Check size={18} className="green" /></div>; })}<Link className="text-link" href="/?view=directory">Find alumni <ArrowRight size={15} /></Link></section></div></>;
}
