import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useMDXComponents } from '@/mdx-components'

describe('useMDXComponents Cover', () => {
  const components = useMDXComponents({})
  const Cover = components.Cover as React.ComponentType<{
    src: string
    alt: string
    caption?: string
    width?: number
    height?: number
  }>

  const blobUrl =
    'https://srre0j7eaor7spzn.public.blob.vercel-storage.com/blog/salak-ii-2180-mdpl/Gemini_Generated_Image_5bb8f02c87d7d654-zQ0aT3wtSL5zk4dXPJ15bU3BBh9qEL.jpeg'

  it('renders an optimized image with default dimensions and caption', () => {
    render(
      <Cover
        src={blobUrl}
        alt="Salak II mist trail"
        caption="Gunung Salak II"
      />,
    )

    const img = screen.getByRole('img', { name: 'Salak II mist trail' })
    expect(img).toHaveAttribute(
      'src',
      expect.stringContaining(encodeURIComponent(blobUrl)),
    )
    expect(img).toHaveAttribute('width', '1200')
    expect(img).toHaveAttribute('height', '675')
    expect(screen.getByText('Gunung Salak II')).toBeInTheDocument()
  })

  it('respects custom dimensions and omits figcaption when caption is not provided', () => {
    const { container } = render(
      <Cover
        src={blobUrl}
        alt="Salak II portrait cover"
        width={1728}
        height={2304}
      />,
    )

    const img = screen.getByRole('img', { name: 'Salak II portrait cover' })
    expect(img).toHaveAttribute('width', '1728')
    expect(img).toHaveAttribute('height', '2304')
    expect(container.querySelector('figcaption')).toBeNull()
  })
})
