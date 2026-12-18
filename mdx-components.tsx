import type { MDXComponents } from 'mdx/types'
import Image from 'next/image'
import { ComponentPropsWithoutRef } from 'react'
import { highlight } from 'sugar-high'

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    ...components,
    Cover: ({
      src,
      alt,
      caption,
      width = 1200,
      height = 675,
    }: {
      src: string
      alt: string
      caption?: string
      width?: number
      height?: number
    }) => {
      return (
        <figure>
          <Image
            src={src}
            alt={alt}
            width={width}
            height={height}
            sizes="(max-width: 640px) 100vw, 608px"
            priority
            className="h-auto w-full rounded-xl"
          />
          {caption && (
            <figcaption className="text-center">{caption}</figcaption>
          )}
        </figure>
      )
    },
    code: ({ children, ...props }: ComponentPropsWithoutRef<'code'>) => {
      const codeHTML = highlight(children as string)
      return <code dangerouslySetInnerHTML={{ __html: codeHTML }} {...props} />
    },
  }
}
