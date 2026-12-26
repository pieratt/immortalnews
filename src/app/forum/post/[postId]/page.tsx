'use client'

import React from 'react'
import { notFound } from 'next/navigation'
import useSWR from 'swr'
import type { PostWithReplies } from '@/app/api/posts/[postId]/route'
import { discussionCopy } from '@/lib/forumRows'
import { ForumThread } from '../../ForumBoard'

const fetcher = (url: string) => fetch(url).then(res => res.json())

function PostPageContent({ postId }: { postId: string }) {
  const { data: post, error, isLoading, mutate } = useSWR<PostWithReplies | { error: string }>(
    `/api/posts/${postId}`,
    fetcher,
  )

  if (error) {
    return <div className="forum-board"><p className="forum-empty">Could not load this discussion.</p></div>
  }

  if (isLoading || !post) {
    return <div className="forum-board"><p className="forum-empty">Loading discussion…</p></div>
  }

  if ('error' in post) {
    notFound()
  }

  const copy = discussionCopy(post)
  const replies = (post.replies || []).filter(reply => reply.id !== post.id)

  return (
    <ForumThread
      title={copy.title}
      topic={post.topic}
      post={post}
      replies={replies}
      onPosted={() => mutate()}
    />
  )
}

export default function PostPage({ params }: { params: Promise<{ postId: string }> }) {
  const { postId } = React.use(params)
  return <PostPageContent postId={postId} />
}
